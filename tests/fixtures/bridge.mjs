import readline from 'node:readline';
let held;
readline.createInterface({ input: process.stdin }).on('line', line => {
  const {id, command, params} = JSON.parse(line);
  if (command === 'crash') process.exit(7);
  if (command === 'hang') return;
  if (command === 'hold_response') { held={id,success:true,data:params.value}; return; }
  if (command === 'release_previous') { console.log(JSON.stringify(held)); held=undefined; }
  if (command === 'malformed') { console.log('invalid json'); return; }
  setTimeout(() => console.log(JSON.stringify({id,success:command !== 'reject',data:params.value,error:'Intentional failure'})),params.delay || 0);
});
