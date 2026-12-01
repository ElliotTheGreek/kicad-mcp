"""Host protocol tests only. These do not stand in for assembled-board measurements."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1]/os.environ.get('GAS_ARRAY_DIR','designs/gas-array')
spec=importlib.util.spec_from_file_location('bringup',root/'firmware/bringup.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
m.sleep_ms=lambda ms:None
assert m.crc8(b'\xbe\xef')==0x92
assert m.crc8(b'\x80\x00')==0xa2
assert m.crc8(b'\x66\x66')==0x93
class Bus:
    def __init__(self,fault=None):self.fault=fault;self.commands=[]
    def scan(self):return list(m.EXPECTED)[:-1] if self.fault=='missing' else list(m.EXPECTED)
    def readfrom_mem(self,addr,reg,n):
        if self.fault=='nack':raise OSError('NACK')
        if self.fault=='short':return b''
        if addr==0x52:return b'\x60\x01'
        if reg==0xd0:return b'\x61'
        return bytes([9 if self.fault=='wrongvariant' else 2 if addr==0x37 else 1])
    def writeto(self,addr,data):
        assert addr==0x59;self.commands.append(data)
        return 1 if self.fault=='write' else len(data)
    def readfrom(self,addr,n):
        assert addr==0x59
        if self.fault=='sgpshort':return b'\0'
        words=[0xbeef,0x1234,0xabcd] if self.commands[-1]==b'\x36\x82' else [0xd401 if self.fault=='selftest' else 0xd400]
        data=b''
        for word in words:
            b=word.to_bytes(2,'big');data+=b+bytes([m.crc8(b)^(1 if self.fault=='crc' else 0)])
        return data
cases=[]
for fault in [None,'missing','nack','short','wrongvariant','write','sgpshort','selftest','crc']:
    bus=Bus(fault)
    with contextlib.redirect_stdout(io.StringIO()):result=m.run(bus)
    assert result['passed']==(fault is None),(fault,result)
    assert bus.commands[-1]==b'\x36\x15'
    cases.append({'case':fault or 'valid identities and CRC','passed':True})
report={'passed':True,'crc_reference_vectors':3,'protocol_cases':cases,'hardware_tested':False}
(root/'reports/firmware-host-tests.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
