"""Saved-file correction: eliminate LED-supply back-power through ADC AIN2."""
from pathlib import Path
import json, pcbnew as p
r=Path(__file__).resolve().parents[1]/'designs/light-array'
s=r/'hardware/light-array.kicad_sch'
t=s.read_text();old='(label "V5_LED" (at 579.12 318.77 90)'
assert t.count(old)==1
t=t.replace(old,'(label "VA3V3" (at 579.12 318.77 90)').replace('LED_MON','SUPPLY_MON');s.write_text(t)
pcb=r/'hardware/light-array.kicad_pcb';b=p.LoadBoard(str(pcb))
f=next(f for f in b.GetFootprints() if f.GetReference()=='R16')
pad=next(a for a in f.Pads() if a.GetNumber()=='1');assert pad.GetNetname()=='/V5_LED'
pad.SetNet(b.FindNet('/VA3V3'));p.SaveBoard(str(pcb),b)
pcb.write_text(pcb.read_text().replace('LED_MON','SUPPLY_MON'))
n=r/'expected-nets.json';d=json.loads(n.read_text());d['V5_LED'].remove('R16.1');d['VA3V3'].append('R16.1');d['SUPPLY_MON']=d.pop('LED_MON');n.write_text(json.dumps(d,indent=2))
build=r.parents[1]/'scripts/light-array-build.mjs';build.write_text(build.read_text().replace('LED_MON','SUPPLY_MON'))
print('ADC AIN2 now monitors its own analog supply / 2, with no path from LED 5V into an unpowered ADC.')
