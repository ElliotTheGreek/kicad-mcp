import fs from 'node:fs/promises';
import path from 'node:path';
import {withMcp} from './light-array-mcp.mjs';
import {markUnusedPins} from './light-array-unused.mjs';
const parts=[],placements=[],nets={};
const R='Resistor_SMD:R_0402_1005Metric',C='Capacitor_SMD:C_0402_1005Metric',C6='Capacitor_SMD:C_0603_1608Metric',C8='Capacitor_SMD:C_0805_2012Metric';
const JST='Connector_JST:JST_SH_SM04B-SRSS-TB_1x04-1MP_P1.00mm_Horizontal';
const LGA='LightArray:AS7265x_LGA20_4.7x4.5mm';
const net=(name,...pins)=>{nets[name]=(nets[name]||[]).concat(pins);};
function part(ref,symbol,value,footprint,x,y,rotation=0,layer='B.Cu'){
 parts.push({reference:ref,symbol,value,footprint,exclude_from_bom:/^(H|TP|JP|#)/.test(ref)});
 if(!ref.startsWith('#'))placements.push({reference:ref,x,y,rotation,layer});
}
function passive(ref,symbol,value,fp,x,y,a,b,rot=0,layer='B.Cu'){part(ref,symbol,value,fp,x,y,rot,layer);net(a,ref+'.1');net(b,ref+'.2');}
const cap=(n,value,x,y,a='V3V3',rot=0,layer='B.Cu',fp=C)=>passive('C'+n,'capacitor',value,fp,x,y,a,'GND',rot,layer);
const res=(n,value,x,y,a,b,rot=0,layer='B.Cu')=>passive('R'+n,'resistor',value,R,x,y,a,b,rot,layer);
await withMcp('build',async(call,root)=>{
 const hw=path.join(root,'hardware');await fs.mkdir(hw,{recursive:true});
 const sch=path.join(hw,'light-array.kicad_sch'),pcb=path.join(hw,'light-array.kicad_pcb');
 await call('install_component_library',{libraryName:'LightArray',footprintPath:path.join(root,'library-source/LightArray.pretty'),destinationDir:hw,overwrite:true});
 await fs.writeFile(path.join(hw,'fp-lib-table'),'(fp_lib_table (version 7) (lib (name "LightArray") (type "KiCad") (uri "${KIPRJMOD}/LightArray.pretty") (options "") (descr "Light Array datasheet-checked footprints")))\n');
 await call('circuit_start_session',{name:'Light Array Rev A',description:'45x45 mm multispectral head with 18mm central opening, Triad + AS7343 + UV + proximity + InGaAs; 11 independently driven excitation LEDs'});
 const P=(number,name,type='passive')=>({number:String(number),name,type});
 async function define(name,pins,description=''){await call('circuit_define_symbol',{name,pins,description});}
 const ascommon=[P(2,'RESETn','input'),P(13,'INTn','open_collector'),P(14,'VDD2','power_in'),P(15,'LED_DRV','open_collector'),P(16,'GND','power_in'),P(17,'VDD1','power_in'),P(18,'LED_IND','open_collector')];
 await define('AS72651_Gen2',[...ascommon,P(1,'SLV1_RESETn','output'),P(3,'SCK','output'),P(4,'MOSI','output'),P(5,'MISO','input'),P(6,'CSn','output'),P(7,'NC','no_connect'),P(8,'I2C_EN','input'),P(9,'SCL_M','output'),P(10,'SDA_M','bidirectional'),P(11,'SCL_RX','bidirectional'),P(12,'SDA_TX','bidirectional'),P(19,'NC','no_connect'),P(20,'SLV2_RESETn','output')],'AS7265x DS000612 1-04 pp4-6, generation2; official standard firmware v12 required');
 await define('AS7265x_Slave',[...ascommon,P(9,'SCL','input'),P(10,'SDA','bidirectional'),...[1,3,4,5,6,7,8,11,12,19,20].map(n=>P(n,'NC','no_connect'))],'AS72652/53 generation2 pinout; unused/NC pins intentionally unconnected');
 await define('AS7343',[P(1,'VDD1V8','power_in'),P(2,'SCL','input'),P(3,'GND','power_in'),P(4,'LDR','open_collector'),P(5,'PGND','power_in'),P(6,'GPIO','bidirectional'),P(7,'INTn','open_collector'),P(8,'SDA','bidirectional')]);
 await define('LTR390',[P(1,'VDD','power_in'),P(2,'NC','no_connect'),P(3,'GND','power_in'),P(4,'SCL','input'),P(5,'INTn','open_collector'),P(6,'SDA','bidirectional')]);
 await define('VCNL4040',[P(1,'GND','power_in'),P(2,'LED_SINK','open_collector'),P(3,'VDD','power_in'),P(4,'LED_A','passive'),P(5,'LED_K','passive'),P(6,'INTn','open_collector'),P(7,'SDA','bidirectional'),P(8,'SCL','input')]);
 await define('InGaAs',[P(1,'CASE'),P(2,'ANODE'),P(3,'CASE'),P(4,'CASE'),P(5,'CATHODE'),P(6,'CASE')]);
 await define('Flash_SPI',[P(1,'CSn','input'),P(2,'SO','output'),P(3,'WPn','input'),P(4,'GND','power_in'),P(5,'SI','input'),P(6,'SCK','input'),P(7,'HOLDn','input'),P(8,'VCC','power_in')]);
 const outpins=[3,4,5,6,8,9,10,11,14,15,16,17,19,20,21,22];
 await define('TLC59116_RHB',[P(1,'A2','input'),P(2,'A3','input'),...outpins.map((n,i)=>P(n,'OUT'+i,'open_collector')),...[7,18,23,33].map(n=>P(n,'GND','power_in')),...[12,13,28,29].map(n=>P(n,'NC','no_connect')),P(24,'RESETn','input'),P(25,'SCL','input'),P(26,'SDA','bidirectional'),P(27,'VCC','power_in'),P(30,'REXT'),P(31,'A0','input'),P(32,'A1','input')],'TI SLDS157E QFN RHB32 pinout, exposed pad33 ground, address0x61');
 await define('OPA2320',[P(1,'OUT_A','output'),P(2,'IN_A_NEG','input'),P(3,'IN_A_POS','input'),P(4,'VNEG','power_in'),P(5,'IN_B_POS','input'),P(6,'IN_B_NEG','input'),P(7,'OUT_B','output'),P(8,'VPOS','power_in')]);
 await define('ADS1115',[P(1,'ADDR','input'),P(2,'ALERTn','open_collector'),P(3,'GND','power_in'),P(4,'AIN0','input'),P(5,'AIN1','input'),P(6,'AIN2','input'),P(7,'AIN3','input'),P(8,'VDD','power_in'),P(9,'SDA','bidirectional'),P(10,'SCL','input')]);
 await define('Qwiic_Source',[P(1,'GND','power_out'),P(2,'V3V3','power_out'),P(3,'SDA'),P(4,'SCL'),P('MP','SHIELD')]);
 await define('Qwiic_Chain',[P(1,'GND'),P(2,'V3V3'),P(3,'SDA'),P(4,'SCL'),P('MP','SHIELD')]);
 await define('LED_Power',[P(1,'V5_EXT','power_out'),P(2,'GND')]);
 // Compact central optical group. All light-sensitive parts are on F.Cu.
 for(const [i,x,y] of [[1,15,11],[2,20.6,11],[3,15,16.6]]){
  part('U'+i,i===1?'AS72651_Gen2':'AS7265x_Slave','AS7265'+i,LGA,x,y,0,'F.Cu');
  net('V3V3',`U${i}.14`,`U${i}.17`);net('GND',`U${i}.16`);
  cap(i*2-1,'100nF',x-1.8,y-1.5);cap(i*2,'1uF',x+1.8,y-1.5,'V3V3',0,'B.Cu',C6);
 }
 net('TRIAD_RESET','U1.2');net('SLV1_RESET','U1.1','U2.2');net('SLV2_RESET','U1.20','U3.2');
 net('SCL_PRIVATE','U1.9','U2.9','U3.9');net('SDA_PRIVATE','U1.10','U2.10','U3.10');
 net('SCL','U1.11');net('SDA','U1.12');net('TRIAD_INT','U1.13');net('I2C_MODE','U1.8');
 res(1,'4.7k',18,7.1,'V3V3','SCL_PRIVATE');res(2,'4.7k',18,8.7,'V3V3','SDA_PRIVATE');
 res(3,'10k',9,10,'V3V3','TRIAD_RESET');res(4,'10k',9,11.5,'V3V3','I2C_MODE');res(5,'10k',9,13,'V3V3','TRIAD_INT');
 part('U4','AS7343','AS7343-DLGM','Package_LGA:AMS_OLGA-8_2x3.1mm_P0.8mm',19.5,16.5,0,'F.Cu');
 net('V1V8','U4.1');net('GND','U4.3','U4.5');net('SCL_1V8','U4.2');net('SDA_1V8','U4.8');net('AS7343_INT','U4.7');
 cap(7,'100nF',19.5,16.5,'V1V8');
 part('U5','LTR390','LTR-390UV-01','LightArray:LTR390_ChipLED6_2x2mm',22.5,15.7,0,'F.Cu');
 net('V3V3','U5.1');net('GND','U5.3');net('SCL','U5.4');net('SDA','U5.6');net('UV_INT','U5.5');cap(8,'100nF',22.5,15.7);
 part('U6','VCNL4040','VCNL4040M3OE','LightArray:VCNL4040_2x4mm',25,11.5,270,'F.Cu');
 net('GND','U6.1');net('VCNL_SINK','U6.2','U6.5');net('VCNL_VDD','U6.3');net('V3V3','U6.4');net('VCNL_INT','U6.6');net('SDA','U6.7');net('SCL','U6.8');
 res(6,'10',26.5,8.5,'V3V3','VCNL_VDD');cap(9,'1uF',26.5,10,'VCNL_VDD',0,'B.Cu',C6);cap(10,'10uF',26.5,12,'V3V3',0,'B.Cu',C8);
 part('#FLG1','power:PWR_FLAG','PWR_FLAG',undefined,0,0);net('VCNL_VDD','#FLG1.1');
 // Firmware flash on rear with complete SPI/reset/mode access, no optical status LEDs.
 part('U7','Flash_SPI','AT25SF041B-SSHB-T','Package_SO:SOIC-8_3.9x4.9mm_P1.27mm',9,6,0);
 net('SPI_CS','U1.6','U7.1');net('SPI_MISO','U1.5','U7.2');net('SPI_MOSI','U1.4','U7.5');net('SPI_SCK','U1.3','U7.6');net('GND','U7.4');net('V3V3','U7.3','U7.7','U7.8');cap(11,'100nF',12.8,4);
 res(7,'10k',12.8,6,'V3V3','SPI_CS');
 part('J5','Connector_Generic:Conn_02x04_Odd_Even','SPI_3V3_PROGRAM','Connector_PinHeader_1.27mm:PinHeader_2x04_P1.27mm_Vertical',3.1,5,0,'B.Cu');
 for(const [p,n] of [[1,'SPI_MISO'],[2,'V3V3'],[3,'SPI_SCK'],[4,'SPI_MOSI'],[5,'SPI_CS'],[6,'GND'],[7,'TRIAD_RESET'],[8,'I2C_MODE']])net(n,'J5.'+p);
 // TLC59116 16 independent sinks, only eleven populated. Full-scale limited to ~17.5mA.
 part('U8','TLC59116_RHB','TLC59116IRHBR','Package_DFN_QFN:Texas_RHB0032E_VQFN-32-1EP_5x5mm_P0.5mm_EP3.45x3.45mm',29,20,0,'B.Cu');
 net('GND','U8.1','U8.2','U8.7','U8.18','U8.23','U8.32','U8.33');net('V3V3','U8.27','U8.31');net('LED_RESET','U8.24');net('SCL','U8.25');net('SDA','U8.26');net('LED_REXT','U8.30');
 cap(12,'100nF',25,23);res(8,'1.07k 1%',29,24,'LED_REXT','GND');res(9,'10k',31,24,'V3V3','LED_RESET');
 const ledSpecs=[
  [1,'365nm','VLMU1610-365-135','LightArray:VLMU1610_1.6x1.6mm',11,9,0],
  [2,'405nm','VLMU3100-GS08','LightArray:LED_PLCC2_3.5x2.8mm',13,5.5,0],
  [3,'White','VLMW1300-GS08','LED_SMD:LED_0603_1608Metric',19,5.5,0],
  [4,'850nm','VSMY1850X01','LED_SMD:LED_0805_2012Metric',25,5.5,0],
  [5,'940nm','VSMY1940X01','LED_SMD:LED_0805_2012Metric',29,9,90],
  [6,'1050nm','MTSM5010-199-IR','LightArray:Marktech_LED1206',29,14,90],
  [7,'1200nm','MTSM0012-194-IR','LightArray:Marktech_LED1206',28,21.5,0],
  [8,'1300nm','MTSM0013-194-IR','LightArray:Marktech_LED1206',23,24,0],
  [9,'1460nm','MTSM6014-194-IR','LightArray:Marktech_LED1206',18,24,0],
  [10,'1550nm','MTSM5015-194-IR','LightArray:Marktech_LED1206',12.5,23,0],
  [11,'1650nm','MTSM5116MT2-BK','LightArray:LED_PLCC2_3.5x2.8mm',9,17,90],
 ];
 for(const [n,wl,mpn,fp,x,y,rot] of ledSpecs){part('D'+n,'Device:LED',mpn,fp,x,y,rot,'F.Cu');net('V5_LED','D'+n+'.2');net('LED_'+wl,'D'+n+'.1','U8.'+outpins[n-1]);}
 // Dedicated excitation supply with a series enclosure-interlock loop.
 part('J3','LED_Power','5V_LED_INPUT','Connector_PinHeader_2.54mm:PinHeader_1x02_P2.54mm_Vertical',34,23,0,'F.Cu');net('V5_EXT','J3.1');net('GND','J3.2');
 part('J4','Connector_Generic:Conn_01x02','LID_INTERLOCK','Connector_PinHeader_1.27mm:PinHeader_1x02_P1.27mm_Vertical',34,18.5,0,'F.Cu');net('V5_EXT','J4.1');net('V5_LED','J4.2','#FLG2.1');
 part('#FLG2','power:PWR_FLAG','PWR_FLAG',undefined,0,0);cap(13,'10uF',34,23,'V5_LED',90,'B.Cu',C8);cap(14,'100nF',34,26,'V5_LED');
 // Buffered midpoint and zero-bias InGaAs transimpedance amplifier, differential ADC.
 part('PD1','InGaAs','MTSM1346SMF1-100','LightArray:MTSM1346SMF1_3x3mm',23,19.5,0,'F.Cu');
 net('GND','PD1.1','PD1.3','PD1.4','PD1.6');net('VREF','PD1.2');net('PD_SUM','PD1.5');
 part('U9','OPA2320','OPA2320AIDGKR','Package_SO:VSSOP-8_3x3mm_P0.65mm',23,19.5,0,'B.Cu');
 net('TIA_OUT','U9.1');net('PD_SUM','U9.2');net('VREF','U9.3','U9.6','U9.7');net('MID_RAW','U9.5');net('GND','U9.4');net('VA3V3','U9.8');
 res(10,'100k 0.1%',19.7,19,'TIA_OUT','PD_SUM',90);passive('C15','capacitor','100pF C0G',C,19.7,21,'TIA_OUT','PD_SUM',90);
 res(11,'10k 0.1%',23,23,'VA3V3','MID_RAW');res(12,'10k 0.1%',23,24.5,'MID_RAW','GND');cap(16,'1uF',23,26,'MID_RAW',0,'B.Cu',C6);
 res(13,'10',25,26,'V3V3','VA3V3');cap(17,'4.7uF',27,26,'VA3V3',0,'B.Cu',C6);cap(18,'100nF',25.6,17.2,'VA3V3');
 part('#FLG3','power:PWR_FLAG','PWR_FLAG',undefined,0,0);net('VA3V3','#FLG3.1');
 part('U10','ADS1115','ADS1115IDGSR','Package_SO:MSOP-10_3x3mm_P0.5mm',16,23,0,'B.Cu');
 net('GND','U10.1','U10.3','U10.7');net('ADC_RDY','U10.2');net('ADC_TIA','U10.4');net('ADC_REF','U10.5');net('SUPPLY_MON','U10.6');net('VA3V3','U10.8');net('SDA','U10.9');net('SCL','U10.10');
 res(14,'100',18.6,23,'TIA_OUT','ADC_TIA',90);res(15,'100',18.6,25,'VREF','ADC_REF',90);cap(19,'10nF',13.5,26,'ADC_TIA');cap(20,'10nF',15.5,26,'ADC_REF');cap(21,'100nF',12,22,'VA3V3');
 res(16,'100k 1%',12,24,'VA3V3','SUPPLY_MON');res(17,'100k 1%',10,24,'SUPPLY_MON','GND');cap(22,'10nF',10,26,'SUPPLY_MON');
 // Regulated AS7343 supply and I2C level translation per the recommended 1.8V pullups.
 part('U11','Regulator_Linear:AP2112K-1.8','AP2112K-1.8TRG1',undefined,5.5,19,90,'B.Cu');net('V3V3','U11.1','U11.3');net('GND','U11.2');net('V1V8','U11.5');cap(23,'1uF',5.5,16,'V3V3',0,'B.Cu',C6);cap(24,'1uF',5.5,22,'V1V8',0,'B.Cu',C6);
 for(const [n,y,lo,hi] of [[1,17,'SDA_1V8','SDA'],[2,21,'SCL_1V8','SCL']]){part('Q'+n,'Transistor_FET:BSS138','BSS138',undefined,10.5,y,90,'B.Cu');net('V1V8','Q'+n+'.1');net(lo,'Q'+n+'.2');net(hi,'Q'+n+'.3');}
 res(18,'4.7k',8,17,'V1V8','SDA_1V8',90);res(19,'4.7k',8,21,'V1V8','SCL_1V8',90);res(20,'10k',20,14,'V1V8','AS7343_INT');
 // Qwiic bus, two sockets and switchable board pullups.
 for(const [n,x,rot] of [[1,3.25,270],[2,34.75,90]]){part('J'+n,n===1?'Qwiic_Source':'Qwiic_Chain','QWIIC_3V3',JST,x,13,rot,'F.Cu');net('GND','J'+n+'.1','J'+n+'.MP');net('V3V3','J'+n+'.2');net('SDA','J'+n+'.3');net('SCL','J'+n+'.4');}
 cap(25,'22uF',5,12,'V3V3',90,'B.Cu',C8);
 part('JP1','Jumper:SolderJumper_2_Bridged','I2C_PULLUPS','Jumper:SolderJumper-2_P1.3mm_Bridged_RoundedPad1.0x1.5mm',5,25,0,'B.Cu');net('V3V3','JP1.1');net('PULLUPS','JP1.2');res(21,'4.7k',3.5,27,'PULLUPS','SDA');res(22,'4.7k',6,27,'PULLUPS','SCL');
 res(23,'10k',24,14,'V3V3','UV_INT');res(24,'10k',26.5,14,'V3V3','VCNL_INT');res(25,'10k',12,19.5,'V3V3','ADC_RDY');
 const tps=[['V3V3',15,4],['GND',17,4],['V1V8',5,23.5],['VREF',23,27.5],['TIA_OUT',20,27.5],['SDA',15,6],['SCL',17,6],['TRIAD_INT',8,14.5],['AS7343_INT',21,14],['UV_INT',23,13],['VCNL_INT',28,14],['LED_RESET',32,22],['ADC_RDY',12,18],['V5_LED',34,27.5]];
 tps.forEach(([n,x,y],i)=>{part('TP'+(i+1),'Connector:TestPoint',n,'TestPoint:TestPoint_Pad_D1.0mm',x,y,0,'B.Cu');net(n,'TP'+(i+1)+'.1');});
 for(const [n,x,y] of [[1,2.3,2.3],[2,35.7,2.3],[3,2.3,27.7],[4,35.7,27.7]])part('H'+n,'Mechanical:MountingHole','M1.6','LightArray:MountingHole_1.8mm_M1.6',x,y,0,'F.Cu');
 part('H5','Mechanical:MountingHole','18mm CENTER OPENING','LightArray:OpticalOpening_D18mm',22.5,22.5,0,'F.Cu');
 // Place large ICs on the first two rows, then passives in referenced order; no inferred pin names.
 const ordered=[...parts.filter(p=>/^(U|PD|Q)/.test(p.reference)),...parts.filter(p=>!/^(U|PD|Q)/.test(p.reference))];
 for(let i=0;i<ordered.length;i++){
  const p=ordered[i];await call('circuit_add_component',p);
  await call('circuit_place_component',{reference:p.reference,x:45.72+(i%10)*76.2,y:50.8+Math.floor(i/10)*45.72});
  if(i%20===0)console.log('Schematic parts',i+1,'of',ordered.length);
 }
 for(const [name,pins] of Object.entries(nets))await call('circuit_create_net',{name,pins,is_power:['GND','V3V3','V1V8','VA3V3','V5_EXT','V5_LED','VCNL_VDD'].includes(name)});
 await fs.writeFile(path.join(root,'expected-nets.json'),JSON.stringify(nets,null,2));await fs.writeFile(path.join(root,'components.json'),JSON.stringify(parts,null,2));await fs.writeFile(path.join(root,'placements.json'),JSON.stringify(placements,null,2));await fs.writeFile(path.join(root,'leds.json'),JSON.stringify(ledSpecs.map(([n,wavelength,mpn,footprint,x,y,rotation])=>({reference:'D'+n,channel:n-1,wavelength,mpn,footprint,x,y,rotation})),null,2));
 await call('circuit_generate_schematic',{output_path:sch,title:'Light Array A - UV / VIS / NIR / SWIR - 11 excitation channels',auto_layout:false,paper_size:'A1',label_stubs:true});
 await markUnusedPins(call,sch,root);
 const b=await call('build_pcb',{schPath:sch,outputPath:pcb,width:45,height:45,layers:4,placements,overwrite:process.argv.includes('--rebuild')});console.log('PCB components',b.componentCount);
 await call('configure_pcb',{pcbPath:pcb,thickness:1.2,clearance:.15,trackWidth:.2,viaDiameter:.55,viaDrill:.25,edgeClearance:.3,holeClearance:.25,silkClearance:.1,silkTextHeight:.8,silkTextThickness:.1});
 await call('update_pcb_layout',{pcbPath:pcb,hideValues:true,hideReferences:true});
 const d=await call('run_drc',{pcbPath:pcb,reportPath:path.join(root,'reports/initial-drc.json')});console.log('DRC',JSON.stringify(d.summary));
});
