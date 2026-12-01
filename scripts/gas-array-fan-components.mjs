// Rev B fan subsystem. Physical pin maps transcribed from TI datasheets.
export async function addFan({call,part,passive,net,parts,placements}){
 const pin=(number,name,type='passive')=>({number:String(number),name,type});
 await call('circuit_define_symbol',{name:'TCA9536_DGK_Fan',pins:[pin(1,'FAN_POWER','output'),pin(2,'FAN_RUN','output'),pin(3,'FAULTn','input'),pin(4,'GND','power_in'),pin(5,'P3_UNUSED','no_connect'),pin(6,'SCL','input'),pin(7,'SDA','bidirectional'),pin(8,'VCC','power_in')],description:'TCA9536DGKR, fixed 7-bit address 0x41. Ports power up as inputs with pullups; external 1k pulldowns guarantee enables low.'});
 await call('circuit_define_symbol',{name:'TPS2553_DBV_Latch',pins:[pin(1,'IN','power_in'),pin(2,'GND','power_in'),pin(3,'EN','input'),pin(4,'FAULTn','open_collector'),pin(5,'ILIM','passive'),pin(6,'OUT','power_out')],description:'TPS2553DBVR-1 latch-off variant. 37.4k 1% programs approx 0.630 to 0.771 A input limit.'});
 await call('circuit_define_symbol',{name:'TPS61023_DRL',pins:[pin(1,'FB','input'),pin(2,'EN','input'),pin(3,'VIN','power_in'),pin(4,'GND','power_in'),pin(5,'SW','passive'),pin(6,'VOUT','power_out')],description:'TPS61023DRLR boost, true output disconnect when disabled. 73.2k/10k 0.1% divider, 1uH shielded inductor.'});
 const R='Resistor_SMD:R_0402_1005Metric',C='Capacitor_SMD:C_0402_1005Metric',C8='Capacitor_SMD:C_0805_2012Metric';
 part('U9','TCA9536_DGK_Fan','TCA9536DGKR','Package_SO:VSSOP-8_3x3mm_P0.65mm',13.5,11.1,0,'B.Cu',431.8,40.64);
 part('U10','TPS2553_DBV_Latch','TPS2553DBVR-1','Package_TO_SOT_SMD:SOT-23-6',11.3,2.5,90,'B.Cu',431.8,111.76);
 part('U11','TPS61023_DRL','TPS61023DRLR','Package_TO_SOT_SMD:SOT-563',17,6.5,90,'B.Cu',533.4,111.76);
 part('L1','Device:L','1uH XFL4020-102MEC','GasArray:XFL4020',17,2.7,270,'B.Cu',533.4,78.74);
 part('J3','Connector_Generic:Conn_01x02','FAN 5V 0.2A','GasArray:Fan_Wire_2P',31.2,7.2,0,'F.Cu',558.8,200.66);
 part('D1','Device:D_Schottky','PMEG2010ER','Diode_SMD:Nexperia_CFP3_SOD-123W',34.4,7.2,90,'B.Cu',508,200.66);
 net('V3V3','U9.8','U10.1');net('GND','U9.4','U10.2','U11.4','J3.2','D1.2');net('SDA','U9.7');net('SCL','U9.6');
 net('FAN_POWER_EN','U9.1','U10.3');net('FAN_RUN_EN','U9.2','U11.2');net('FAN_FAULT_N','U9.3','U10.4');
 net('FAN_ILIM','U10.5');net('FAN_VIN','U10.6','U11.3','L1.1');net('FAN_SW','U11.5','L1.2');net('FAN_5V','U11.6','J3.1','D1.1');net('FAN_FB','U11.1');
 passive('R9','resistor','1k',R,16,6.8,'FAN_POWER_EN','GND',90,'F.Cu',406.4,68.58);
 passive('R10','resistor','1k',R,16.6,8.9,'FAN_RUN_EN','GND',90,'F.Cu',431.8,68.58);
 passive('R11','resistor','10k',R,9.5,12.9,'V3V3','FAN_FAULT_N',90,'B.Cu',457.2,68.58);
 passive('R12','resistor','37.4k 1%',R,13.6,2.3,'FAN_ILIM','GND',90,'B.Cu',406.4,139.7);
 passive('R13','resistor','73.2k 0.1%',R,19.8,8.2,'FAN_5V','FAN_FB',180,'B.Cu',508,139.7);
 passive('R14','resistor','10k 0.1%',R,19.8,9.5,'FAN_FB','GND',0,'B.Cu',533.4,139.7);
 passive('R15','resistor','10k',R,29.5,3.2,'FAN_5V','GND',90,'B.Cu',558.8,139.7);
 passive('C17','capacitor','100nF',C,17.5,12,'V3V3','GND',90,'B.Cu',482.6,68.58);
 passive('C18','capacitor','10uF',C8,7.8,2,'V3V3','GND',0,'F.Cu',431.8,165.1);
 passive('C19','capacitor','10uF',C8,14.7,6.95,'FAN_VIN','GND',90,'B.Cu',457.2,165.1);
 passive('C20','capacitor','10uF',C8,19.9,6.2,'FAN_5V','GND',0,'B.Cu',508,165.1);
 passive('C21','capacitor','10uF',C8,33.5,10.6,'FAN_5V','GND',0,'B.Cu',533.4,165.1);
 passive('C22','capacitor','100nF',C,8.5,2.3,'V3V3','GND',0,'B.Cu',406.4,165.1);
 passive('C23','capacitor','10uF',C8,21.3,1.5,'FAN_VIN','GND',0,'B.Cu',482.6,165.1);
 // Bare solder-through wire holes, no purchased connector body.
 parts.find(p=>p.reference==='J3').exclude_from_bom=true;
 const revised={C13:[21,4],R7:[17,8.35],R8:[17.7,9.55],JP1:[11.8,7.2],TP1:[23,12.6],TP2:[25.2,12.6],TP3:[27.4,12.6],TP4:[30,13],TP5:[31.8,2.3],TP6:[34.2,3.8],TP7:[33.7,12.7]};
 for(const [reference,[x,y]] of Object.entries(revised))Object.assign(placements.find(p=>p.reference===reference),{x,y});
}
