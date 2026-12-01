"""Protocol simulation validates sequencing/failure handling, not physical hardware."""
from pathlib import Path
import importlib.util,json
root=Path(__file__).resolve().parents[1]/'designs/gas-array-fan'
spec=importlib.util.spec_from_file_location('fan',root/'firmware/fan.py')
fan=importlib.util.module_from_spec(spec);spec.loader.exec_module(fan)
fan.sleep_ms=lambda ms:None
class Bus:
    def __init__(self):
        self.reg={1:255,2:0,3:255,0x50:0};self.writes=[];self.fail=None;self.fault=False
    def writeto(self,address,data):
        assert address==0x41
        if self.fail=='nack':raise OSError('NACK')
        if self.fail=='shortwrite':return 1
        r,v=data;self.writes.append((r,v));self.reg[r]=v
        return 2
    def readfrom_mem(self,address,r,count):
        assert address==0x41 and count==1
        if self.fail=='shortread':return b''
        value=self.reg.get(r,0)
        if r==0:
            value=(self.reg[1]&3)|8|(0 if self.fault else 4)
        if self.fail=='mismatch':value^=1
        return bytes([value])
cases=[]
def passed(name):cases.append({'case':name,'passed':True})
def raises(fn):
    try:fn()
    except OSError:return
    raise AssertionError('Expected explicit failure')
b=Bus();f=fan.Fan(b)
assert b.writes[0]==(1,0xfc) and b.writes.index((1,0xfc))<b.writes.index((3,0xfc))
assert not f.status()['boost_enabled'];passed('Boot programs OFF before output direction')
b.writes=[];f.on();assert [v for r,v in b.writes if r==1]==[0xfc,0xfd,0xff];passed('Input charges before boost starts')
f.off();assert b.reg[1]==0xfc;passed('OFF disables both stages')
b.reg[1]=255;fan.Fan(b);assert b.reg[1]==0xfc;passed('MCU-only restart commands existing fan OFF')
b.fault=True;raises(f.on);assert b.reg[1]==0xfc and f.last_fault;passed('Start fault shuts down and propagates')
b.fault=False;f.on();b.fault=True;raises(f.poll);assert b.reg[1]==0xfc;passed('Runtime fault poll shuts down')
for mode in ['nack','shortwrite','shortread','mismatch']:
    b=Bus();f=fan.Fan(b);b.fail=mode;raises(f.on);passed('Explicit '+mode+' failure')
b=Bus();f=fan.Fan(b);b.reg[3]=255;raises(f.on);assert b.reg[1]==0xfc;passed('Expander reset detected without enabling fan')
for action in ['on','poll']:
    b=Bus();f=fan.Fan(b)
    def late_error():raise OSError('Late status read failure')
    f.status=late_error
    raises(getattr(f,action));assert b.reg[1]==0xfc
    passed(action+' attempts OFF on late status failure')
report={'passed':True,'case_count':len(cases),'cases':cases,'hardware_tested':False}
(root/'reports/fan-firmware-host-tests.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
