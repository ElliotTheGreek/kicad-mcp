import path from 'node:path';
import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {getConfig,getKiCadCliPath} from '../dist/config.js';
const cli=getKiCadCliPath(getConfig()),root=path.resolve(process.env.GAS_ARRAY_DIR||'designs/gas-array'),pcb=path.join(root,'hardware/gas-array.kicad_pcb');
const run=args=>execFileSync(cli,args,{windowsHide:true,stdio:'pipe',timeout:120000});
await fs.mkdir(path.join(root,'fabrication/pcb'),{recursive:true});
run(['sch','export','pdf','--output',path.join(root,'reports/schematic.pdf'),pcb.replace('.kicad_pcb','.kicad_sch')]);
run(['pcb','export','gerbers','--check-zones','--layers','F.Cu,In1.Cu,In2.Cu,B.Cu,F.Mask,B.Mask,F.Silkscreen,B.Silkscreen,Edge.Cuts','--output',path.join(root,'fabrication/pcb')+path.sep,pcb]);
run(['pcb','export','drill','--excellon-separate-th','--generate-map','--generate-report','--report-path',path.join(root,'reports/drill-report.txt'),'--output',path.join(root,'fabrication/pcb')+path.sep,pcb]);
run(['pcb','export','pos','--format','csv','--units','mm','--side','both','--output',path.join(root,'fabrication/positions-all.csv'),pcb]);
run(['pcb','export','step','--force','--subst-models','--output',path.join(root,'fabrication/gas-array.step'),pcb]);
run(['pcb','export','stl','--force','--subst-models','--output',path.join(root,'fabrication/gas-array-assembly.stl'),pcb]);
execFileSync(path.join(path.dirname(cli),'python.exe'),['scripts/gas-array-assembly.py'],{windowsHide:true,stdio:'pipe'});
for(const [side,layers] of [['top','F.Fab,Edge.Cuts'],['bottom','B.Fab,Edge.Cuts']]){
 run(['pcb','export','pdf','--mode-single','--scale','0','--black-and-white',...(side==='bottom'?['--mirror']:[]),'--layers',layers,'--output',path.join(root,`fabrication/assembly-${side}.pdf`),path.join(root,'reports/assembly-board.kicad_pcb')]);
}
console.log('Exported final schematic, fabrication layers, separate drills, placement, STEP and assembly PDFs.');
