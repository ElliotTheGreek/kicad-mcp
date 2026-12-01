import { describe, it, expect } from 'vitest';
import { summarizeReport } from '../src/integrations/kicad/cli.js';
import { validateKicadContent } from '../src/utils/kicad-validator.js';
import { parseSExpr, sexprText } from '../src/utils/sexpr.js';
import { createSession, addComponent, addSymbol } from '../src/circuit-builder/session.js';
import { createSymbolDefinition, createComponentFromCustomSymbol } from '../src/circuit-builder/symbol-builder.js';
import { connect, createNamedNet, mergeConnectionsIntoNets, parsePinReference } from '../src/circuit-builder/netlist-builder.js';
function circuit() {
 const s=createSession('unit');
 const symbol=createSymbolDefinition('Pair',[{number:'1A',name:'IN',type:'passive'},{number:'2',name:'OUT',type:'passive'}]);
 addSymbol(s,symbol);
 for(const ref of ['U1','U2','U3']) addComponent(s,createComponentFromCustomSymbol(ref,'Pair','Pair'));
 return s;
}
describe('electrical integrity',()=>{
 it('keeps alphanumeric pad numbers intact',()=>expect(parsePinReference('U1.1A')?.pin).toBe('1A'));
 it('merges transitive connections and pin aliases',()=>{
  const s=circuit();connect(s,'U1.IN','U2.1A');connect(s,'U3.IN','U2.IN');
  expect([...mergeConnectionsIntoNets(s).values()].map(n=>n.nodes.length)).toEqual([3]);
 });
 it('rejects unknown pins without partial net changes',()=>{const s=circuit();expect(createNamedNet(s,'X',['U1.IN','U2.999'])).toBeNull();expect(s.nets.size).toBe(0);});
 it('rejects a named-rail short atomically',()=>{
  const s=circuit();createNamedNet(s,'VCC',['U1.IN']);createNamedNet(s,'GND',['U2.IN']);
  expect(()=>connect(s,'U1.IN','U2.IN')).toThrow('Conflicting');expect(s.connections).toHaveLength(0);
  expect(()=>createNamedNet(s,'GND',['U1.IN'])).toThrow('Conflicting');expect(s.nets.get('GND')?.nodes).toHaveLength(1);
 });
 it('refuses duplicate references',()=>{const s=circuit();expect(()=>addComponent(s,createComponentFromCustomSymbol('U1','Pair','Pair'))).toThrow('Duplicate');});
 it('rejects duplicate custom pins',()=>expect(()=>createSymbolDefinition('bad',[{number:1,name:'A',type:'passive'},{number:1,name:'B',type:'passive'}])).toThrow('unique'));
});
describe('real report semantics',()=>{
 it('counts unrouted and parity errors as failures',()=>{
  const r=summarizeReport({violations:[],unconnected_items:[{severity:'error'}],schematic_parity:[{severity:'warning'}]},'pcb');
  expect(r.passed).toBe(false);expect(r.summary).toEqual({errors:1,warnings:1,total:2});
 });
 it('refuses missing report arrays',()=>expect(()=>summarizeReport({violations:[]},'pcb')).toThrow());
 it('counts all schematic sheets',()=>expect(summarizeReport({sheets:[{violations:[]},{violations:[{severity:'error'}]}]},'sch').summary.errors).toBe(1));
});
describe('format validation',()=>{
 it('accepts valid Edge.Cuts rectangles and multiline shapes',()=>expect(validateKicadContent('(kicad_pcb (version 20250114) (gr_rect (start 0 0) (end 10 10) (layer "Edge.Cuts")) (footprint "x" (fp_rect\n(start 0 0) (end 1 1)\n(fill none))))','pcb').valid).toBe(true));
 it('rejects unbalanced syntax',()=>expect(validateKicadContent('(kicad_sch (version 1)','schematic').valid).toBe(false));
 it('does not confuse UUID references with declarations',()=>{
  const id='d5b05456-71ce-4a0b-9328-8d5137bd3f12';expect(validateKicadContent(`(kicad_sch (version 1) (uuid "${id}") (path "/${id}"))`,'schematic').valid).toBe(true);
 });
 it('preserves quotes and parentheses inside string atoms',()=>{const s='(text "a \\"quoted\\" (thing)")';expect(sexprText(parseSExpr(s))).toBe(s);});
});
