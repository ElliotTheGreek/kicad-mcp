# Executed by the common independent audit with its exported data and helpers.
for ref,pins in {
    'U9':{1:'FAN_POWER_EN',2:'FAN_RUN_EN',3:'FAN_FAULT_N',4:'GND',6:'SCL',7:'SDA',8:'V3V3'},
    'U10':{1:'V3V3',2:'GND',3:'FAN_POWER_EN',4:'FAN_FAULT_N',5:'FAN_ILIM',6:'FAN_VIN'},
    'U11':{1:'FAN_FB',2:'FAN_RUN_EN',3:'FAN_VIN',4:'GND',5:'FAN_SW',6:'FAN_5V'},
    'L1':{1:'FAN_VIN',2:'FAN_SW'},'D1':{1:'FAN_5V',2:'GND'},'J3':{1:'FAN_5V',2:'GND'},
    'R9':{1:'FAN_POWER_EN',2:'GND'},'R10':{1:'FAN_RUN_EN',2:'GND'},
    'R11':{1:'V3V3',2:'FAN_FAULT_N'},'R12':{1:'FAN_ILIM',2:'GND'},
    'R13':{1:'FAN_5V',2:'FAN_FB'},'R14':{1:'FAN_FB',2:'GND'},'R15':{1:'FAN_5V',2:'GND'},
    'C17':{1:'V3V3',2:'GND'},'C18':{1:'V3V3',2:'GND'},'C22':{1:'V3V3',2:'GND'},
    'C19':{1:'FAN_VIN',2:'GND'},'C23':{1:'FAN_VIN',2:'GND'},
    'C20':{1:'FAN_5V',2:'GND'},'C21':{1:'FAN_5V',2:'GND'},
}.items():
    for number,net in pins.items():pin(ref,number,net)
for ref,value in {'U9':'TCA9536DGKR','U10':'TPS2553DBVR-1','U11':'TPS61023DRLR','R9':'1k','R10':'1k','R12':'37.4k 1%','R13':'73.2k 0.1%','R14':'10k 0.1%','R2':'100k 1%','R3':'39.2k 1%','C9':'4.7uF','C10':'4.7uF','C20':'22uF','C21':'22uF'}.items():
    check(ref+' exact selected value',fps[ref]['value']==value)
check('Input limiter precedes boost',actual['FAN_VIN']=={'U10.6','U11.3','L1.1','C19.1','C23.1'})
check('Fan +5 V isolated from Qwiic +3.3 V',not {'J1.2','J2.2'}&actual['FAN_5V'])
check('J3 two 0.8mm plated wire holes',all(p['drill']==[.8,.8] and p['attribute']==0 for p in fps['J3']['pads']) and len(fps['J3']['pads'])==2)
check('J3 wire hole pitch 2.54mm',math.isclose(abs(fps['J3']['pads'][0]['y']-fps['J3']['pads'][1]['y']),2.54,abs_tol=1e-6))
# TCA9536 pull-up current maximum, not the typical pull-up resistance.
check('Enable pulldowns guarantee OFF during input-mode power-up',100e-6*1010<.35 and 100e-6*1010<.4)
check('Enable-high load within GPIO 8mA characterized drive',3.3/990<.008 and 2.6>1.2)
ilim_min=25230/(37.4*1.01)**1.016
ilim_max=22980/(37.4*.99)**.94
check('Input current limit range 0.63 to 0.772A',630<ilim_min<632 and 770<ilim_max<772)
vmin=.580*(1+73.2*.999/(10*1.001))
vmax=.610*(1+73.2*1.001/(10*.999))
check('PWM feedback range within nominal 5V +/-5%',vmin>=4.75 and vmax<=5.25)
sw=[t for t in board['tracks'] if t['net']=='/FAN_SW']
check('Switch loop uses bottom copper with no vias',all(t['type']=='track' and t['layer']=='B.Cu' for t in sw))
check('Switch loop width >=0.30mm',all(t['width']>=.30 for t in sw))
check('Switch loop total length <2.5mm',sum(math.hypot(t['end']['x']-t['start']['x'],t['end']['y']-t['start']['y']) for t in sw)<2.5)
check('Inductor high-current segment >=0.60mm',any(t['width']>=.6 for t in sw))
for ref,xy in {'TP1':(23,12.6),'TP2':(25.2,12.6),'TP3':(27.4,12.6),'TP4':(30,13),'TP5':(31.8,2.3),'TP6':(34.2,3.8),'TP7':(33.7,12.7)}.items():
    check(ref+' revised test-point position',fps[ref]['position']==dict(x=xy[0],y=xy[1]))
power.update({'recommended_available_supply_mA':1000,'fan_rated_output_V':5,'fan_rated_output_A':.2,'fan_input_estimate_mA_at_3v3_85percent_efficiency':1000/(3.3*.85),'input_limiter_min_mA':ilim_min,'input_limiter_max_mA':ilim_max,'fan_and_sensor_peak_estimate_mA_not_guaranteed_max':ilim_max+161.52+6.7,'feedback_PWM_min_max_V':[vmin,vmax],'fan_startup_current':'UNKNOWN; prototype measurement required'})
