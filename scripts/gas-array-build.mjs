// Reproducible schematic and initial PCB, exercised through real MCP stdio.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const root=path.resolve(process.env.GAS_ARRAY_DIR||'designs/gas-array'),hw=path.join(root,'hardware');
const fan=process.env.GAS_ARRAY_FAN==='1',revision=fan?'B':'A';
await fs.mkdir(hw,{recursive:true});
const sch=path.join(hw,'gas-array.kicad_sch'),pcb=path.join(hw,'gas-array.kicad_pcb');
const client=new Client({name:'gas-array-design',version:'1.0'});
const transport=new StdioClientTransport({command:process.execPath,args:[path.resolve('dist/index.js')],cwd:process.cwd(),stderr:'pipe'});
let stderr='';transport.stderr?.on('data',d=>stderr+=d);
const log=[];
async function call(name,args={}){
 const r=await client.callTool({name,arguments:args},undefined,{timeout:180000});
 if(r.isError) throw new Error(name+': '+JSON.stringify(r.content));
 const d=JSON.parse(r.content[0].text); log.push({name,arguments:args,result:d});return d;
}
const R='Resistor_SMD:R_0402_1005Metric',C='Capacitor_SMD:C_0402_1005Metric',C6='Capacitor_SMD:C_0603_1608Metric',C8='Capacitor_SMD:C_0805_2012Metric';
const BME='Package_LGA:Bosch_LGA-8_3x3mm_P0.8mm_ClockwisePinNumbering';
const JST='Connector_JST:JST_SH_SM04B-SRSS-TB_1x04-1MP_P1.00mm_Horizontal';
const TP='TestPoint:TestPoint_Pad_D1.0mm';
const parts=[],placements=[],nets={};
function part(ref,symbol,value,footprint,x,y,rotation=0,layer='F.Cu',sx,sy){parts.push({reference:ref,symbol,value,footprint,sx,sy,exclude_from_bom:/^(H|TP|JP|#)/.test(ref)});if(!ref.startsWith('#'))placements.push({reference:ref,x,y,rotation,layer});}
function net(name,...pins){nets[name]=(nets[name]||[]).concat(pins);}
function passive(ref,symbol,value,fp,x,y,net1,net2,rotation=0,layer='F.Cu',sx,sy){part(ref,symbol,value,fp,x,y,rotation,layer,sx,sy);net(net1,ref+'.1');net(net2,ref+'.2');}
try{
 await client.connect(transport);
 await call('install_component_library',{libraryName:'GasArray',footprintPath:path.join(root,'library-source/GasArray.pretty'),destinationDir:hw,overwrite:true});
 // Portable project table takes precedence over this machine's registration.
 await fs.writeFile(path.join(hw,'fp-lib-table'),'(fp_lib_table (version 7) (lib (name "GasArray") (type "KiCad") (uri "${KIPRJMOD}/GasArray.pretty") (options "") (descr "Gas Array verified custom footprints")))\n');
 await call('circuit_start_session',{name:`Gas Array Rev ${revision}`,description:'40 x 14 mm, 3 BME688 in line, SGP41, ENS160, BME690; Qwiic 3.3 V; independent translated I2C addresses'+(fan?'; I2C controlled protected 5 V fan supply':'')});
 const pin=(number,name,type='passive')=>({number:String(number),name,type});
 await call('circuit_define_symbol',{name:'Qwiic_Source',referencePrefix:'J',pins:[pin(1,'GND','power_out'),pin(2,'3V3','power_out'),pin(3,'SDA','bidirectional'),pin(4,'SCL','bidirectional'),pin('MP','SHIELD')],description:'JST SM04B-SRSS-TB; external 3.3 V source may enter either parallel socket'});
 await call('circuit_define_symbol',{name:'Qwiic_Chain',referencePrefix:'J',pins:[pin(1,'GND'),pin(2,'3V3'),pin(3,'SDA'),pin(4,'SCL'),pin('MP','SHIELD')]});
 await call('circuit_define_symbol',{name:'SGP41',pins:[pin(1,'VDD','power_in'),pin(2,'VSS','power_in'),pin(3,'SDA','bidirectional'),pin(4,'GND_NA','passive'),pin(5,'VDDH','power_in'),pin(6,'SCL','input'),pin(7,'EP','passive')],description:'Sensirion datasheet v1.0; pin7 is grounded die pad'});
 await call('circuit_define_symbol',{name:'ENS160',pins:[pin(1,'SDA','bidirectional'),pin(2,'SCL','input'),pin(3,'ADDR','input'),pin(4,'VDD','power_in'),pin(5,'VDDIO','power_in'),pin(6,'INTn','output'),pin(7,'CSn','input'),pin(8,'VSS','power_in'),pin(9,'VSS_EP','passive')],description:'ScioSense ENS160 datasheet v1.3; I2C address0x52; VDD1.8 V, VDDIO3.3 V'});
 await call('circuit_define_symbol',{name:'BME68x_I2C',pins:[pin(1,'GND','power_in'),pin(2,'CSB','input'),pin(3,'SDA','bidirectional'),pin(4,'SCL','input'),pin(5,'ADDR','input'),pin(6,'VDDIO','power_in'),pin(7,'GND','power_in'),pin(8,'VDD','power_in')],description:'Bosch BME688/BME690 I2C mode: CSB tied to VDDIO; pin5 is address INPUT, not SPI output. Clockwise package numbering.'});
 // Sensors. Schematic slots deliberately separated from PCB placement.
 for(const [i,x,y,address,sx,sy] of [[1,12,4,0,45.72,40.64],[2,20,4,1,111.76,40.64],[3,28,4,0,177.8,40.64],[6,28,10,1,177.8,111.76]]){
  part('U'+i,'BME68x_I2C',i===6?'BME690':'BME688',BME,x,y,0,'F.Cu',sx,sy);
  net('GND',`U${i}.1`,`U${i}.7`);net('V3V3',`U${i}.2`,`U${i}.6`);net('V1V8',`U${i}.8`);net(address?'V3V3':'GND',`U${i}.5`);
  net(i===3||i===6?'SDA_X':'SDA',`U${i}.3`);net(i===3||i===6?'SCL_X':'SCL',`U${i}.4`);
  // Both decouplers on top adjacent to the supply-side pads, using the manufacturer recommended 100nF values.
  const n=i===6?7:(i-1)*2+1;
  passive('C'+n,'capacitor','100nF',C,x-2.9,y+1.19,'V1V8','GND',180,'F.Cu',sx-15.24,sy+25.4);
  passive('C'+(n+1),'capacitor','100nF',C,i===6?30.1:x+.4,i===6?11.4:y+2.9,'V3V3','GND',i===6?0:270,i===6?'B.Cu':'F.Cu',sx+15.24,sy+25.4);
 }
 part('U4','SGP41','SGP41','GasArray:SGP41_DFN6_EP_2.44x2.44mm',12,10,0,'F.Cu',45.72,111.76);
 net('SGP_VDD','U4.1','#FLG1.1');net('GND','U4.2','U4.4','U4.7');net('V3V3','U4.5');net('SDA','U4.3');net('SCL','U4.6');
 passive('R1','resistor','4.7',R,9.1,8.7,'V3V3','SGP_VDD',0,'F.Cu',20.32,137.16);
 passive('C9','capacitor','1uF',C,9.1,10.2,'SGP_VDD','GND',180,'F.Cu',45.72,137.16);
 passive('C10','capacitor','1uF',C,14.8,10.2,'V3V3','GND',0,'F.Cu',71.12,137.16);
 part('#FLG1','power:PWR_FLAG','PWR_FLAG',undefined,0,0,0,'F.Cu',20.32,149.86);
 part('U5','ENS160','ENS160','GasArray:ENS160_LGA9_3x3mm',20,10,0,'F.Cu',111.76,111.76);
 net('SDA','U5.1');net('SCL','U5.2');net('GND','U5.3','U5.8','U5.9');net('V1V8','U5.4');net('V3V3','U5.5','U5.7');net('ENS_INT','U5.6','TP4.1');
 passive('C11','capacitor','10uF',C8,20,12,'V1V8','GND',0,'B.Cu',96.52,137.16);
 passive('C12','capacitor','100nF',C,22.5,10.7,'V3V3','GND',90,'F.Cu',127,137.16);
 part('U7','Interface_Expansion:LTC4316xDD','LTC4316CDD#PBF',undefined,25,6.5,0,'B.Cu',264.16,40.64);
 net('GND','U7.1','U7.3','U7.11');net('XORH','U7.2');net('V3V3','U7.4','U7.5');net('XLATE_RDY','U7.6','TP5.1');net('SDA','U7.7');net('SDA_X','U7.8');net('SCL_X','U7.9');net('SCL','U7.10');
 passive('R2','resistor','1M 1%',R,23,3.9,'V3V3','XORH',0,'B.Cu',238.76,68.58);
 passive('R3','resistor','392k 1%',R,25.1,3.9,'XORH','GND',0,'B.Cu',264.16,68.58);
 passive('R4','resistor','10k',R,28,6,'V3V3','SDA_X',90,'B.Cu',289.56,68.58);
 passive('R5','resistor','10k',R,28,8,'V3V3','SCL_X',90,'B.Cu',314.96,68.58);
 passive('R6','resistor','10k',R,25,9.2,'V3V3','XLATE_RDY',0,'B.Cu',340.36,68.58);
 passive('C13','capacitor','100nF',C,21.3,6,'V3V3','GND',180,'B.Cu',365.76,68.58);
 part('U8','Regulator_Linear:AP2112K-1.8','AP2112K-1.8TRG1',undefined,7.5,7,90,'B.Cu',264.16,116.84);
 net('V3V3','U8.1','U8.3');net('GND','U8.2');net('V1V8','U8.5');
 passive('C14','capacitor','4.7uF',C6,7.5,4.1,'V3V3','GND',0,'B.Cu',238.76,144.78);
 passive('C15','capacitor','10uF',C8,7.5,10.6,'V1V8','GND',0,'B.Cu',264.16,144.78);
 passive('C16','capacitor','22uF',C8,4.4,7,'V3V3','GND',90,'B.Cu',289.56,144.78);
 passive('R7','resistor','4.7k',R,15,5.8,'PULLUPS','SDA',0,'B.Cu',314.96,144.78);
 passive('R8','resistor','4.7k',R,15,8.2,'PULLUPS','SCL',0,'B.Cu',340.36,144.78);
 part('JP1','Jumper:SolderJumper_2_Bridged','PU_ON','Jumper:SolderJumper-2_P1.3mm_Bridged_RoundedPad1.0x1.5mm',12,7,90,'B.Cu',365.76,116.84);net('V3V3','JP1.1');net('PULLUPS','JP1.2');
 // +Y is the socket mouth at footprint orientation zero. Rotations aim mouths outwards.
 part('J1','Qwiic_Source','QWIIC',''+JST,3.25,7,270,'F.Cu',45.72,195.58);
 part('J2','Qwiic_Chain','QWIIC',''+JST,36.75,7,90,'F.Cu',111.76,195.58);
 for(const j of ['J1','J2']){net('GND',j+'.1',j+'.MP');net('V3V3',j+'.2');net('SDA',j+'.3');net('SCL',j+'.4');}
 for(const [n,x,y,name] of [[1,17,7,'V3V3'],[2,19,7,'GND'],[3,22,9,'V1V8'],[4,31,9.5,'ENS_INT'],[5,31,4,'XLATE_RDY'],[6,17,9,'SDA'],[7,19,9,'SCL']]){
  part('TP'+n,'Connector:TestPoint',name,TP,x,y,0,'B.Cu',177.8+(n-1)*25.4,195.58);if(!['ENS_INT','XLATE_RDY'].includes(name))net(name,'TP'+n+'.1');
 }
 for(const [n,x,y] of [[1,3.6,1.7],[2,36.4,1.7],[3,3.6,12.3],[4,36.4,12.3]])part('H'+n,'Mechanical:MountingHole','M1.6','GasArray:MountingHole_1.8mm_M1.6',x,y,0,'F.Cu',45.72+(n-1)*25.4,241.3);
 if(fan)await (await import('./gas-array-fan-components.mjs')).addFan({call,part,passive,net,parts,placements});
 for(const {sx,sy,...p} of parts){await call('circuit_add_component',p);await call('circuit_place_component',{reference:p.reference,x:sx,y:sy});}
 for(const [name,pins] of Object.entries(nets))await call('circuit_create_net',{name,pins,is_power:['GND','V3V3','V1V8','SGP_VDD'].includes(name)});
 await fs.writeFile(path.join(root,'expected-nets.json'),JSON.stringify(nets,null,2));
 await fs.writeFile(path.join(root,'components.json'),JSON.stringify(parts,null,2));
 await call('circuit_generate_schematic',{output_path:sch,title:`Gas Array Rev ${revision} - 6 sensors, Qwiic, 40 x 14 mm`+(fan?', protected 5 V fan':''),auto_layout:false,paper_size:fan?'A2':'A3',label_stubs:true});
 const erc=await call('run_erc',{schPath:sch,reportPath:path.join(root,'reports/erc.json')});console.log('ERC',JSON.stringify(erc));
 const board=await call('build_pcb',{schPath:sch,outputPath:pcb,width:40,height:14,layers:4,placements,overwrite:process.argv.includes('--rebuild')});
 console.log('PCB',JSON.stringify({components:board.componentCount,layers:board.layerCount,width:board.width,height:board.height}));
 await fs.writeFile(path.join(root,'reports/initial-board.json'),JSON.stringify(board,null,2));
 await call('configure_pcb',{pcbPath:pcb,thickness:1,clearance:0.15,trackWidth:0.2,viaDiameter:0.6,viaDrill:0.3,edgeClearance:0.3,holeClearance:0.25,silkClearance:0.1,silkTextHeight:0.8,silkTextThickness:0.1});
 await call('update_pcb_layout',{pcbPath:pcb,hideValues:true,hideReferences:true});
 const drc=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/initial-drc.json')});console.log('DRC',JSON.stringify(drc.summary));
}finally{await fs.writeFile(path.join(root,'reports/build-mcp.json'),JSON.stringify(log,null,2));await fs.writeFile(path.join(root,'reports/build-server.log'),stderr);await client.close();}


