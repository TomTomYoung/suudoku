'use strict';
const $=id=>document.getElementById(id);
const {positions,peers,row,col}=Sudoku;
const labels={easy:'初級',medium:'中級',hard:'上級'};
const tutorial=new URLSearchParams(location.search).get('lesson')==='altchan';
const key=tutorial?'suudoku.lesson.altchan':'suudoku.game.v3';
let game, selected, memo=false, checked=false, suggestion=null;
const past=[],future=[];
const status=message=>{ $('status').textContent=message; };
const locationOf=i=>(row(i)+1)+'行'+(col(i)+1)+'列';
const locked=()=>game.paused || game.done;
const finished=g=>g.answer.every((n,i)=>g.values[i]===n);
const cells=positions.map(i=>{
  const button=document.createElement('button');
  button.className='cell';
  button.dataset.row=row(i);
  button.dataset.col=col(i);
  button.onclick=()=>select(i);
  $('sudoku-grid').append(button);
  return button;
});
const pad=Array.from({length:9},(_,i)=>{
  const b=document.createElement('button');
  b.className='number';
  b.dataset.number=i+1;
  b.append(String(i+1),document.createElement('small'));
  b.onclick=()=>enter(i+1);
  $('number-pad').append(b);
  return b;
});
function storage() { return tutorial?sessionStorage:localStorage; }
function save() {
  try { storage().setItem(key,JSON.stringify(game)); }
  catch { $('save-error').textContent='このブラウザでは途中経過を保存できません。'; }
}
function read() {
  try {
    let g=JSON.parse(storage().getItem(key));
    if (!g && !tutorial) {
      const old=JSON.parse(localStorage.getItem('sudoku-pro-state-v2'));
      if (!old) return;
      g={grid:old.grid.flat(),answer:old.solution.flat(),values:old.userGrid.flat(),level:old.difficulty,
        seed:old.currentSeed,seconds:old.seconds,running:!!old.running,paused:!!old.paused,notes:Array(81).fill(0)};
    }
    if (!g || !Object.hasOwn(labels,g.level) || typeof g.seed!=='string' || !Number.isSafeInteger(g.seconds) || g.seconds<0) return;
    for (const a of [g.grid,g.answer,g.values,g.notes]) if (!Array.isArray(a) || a.length!==81 || !a.every(Number.isInteger)) return;
    if (g.answer.some(n=>n<1 || n>9) || !Sudoku.unique(g.answer) || !g.grid.some(Boolean)) return;
    if (g.values.some((n,i)=>n<0 || n>9 || (g.grid[i] && (n!==g.grid[i] || n!==g.answer[i])))) return;
    if (g.notes.some(n=>n<0 || n>1022)) return;
    g.done=finished(g);
    g.paused=!g.done && !!g.paused;
    return g;
  } catch { return; }
}
function timer() {
  const format=n=>String(n).padStart(2,'0');
  $('timer').textContent=format(Math.floor(game.seconds/60))+':'+format(game.seconds%60);
}
function draw() {
  const {grid,values,notes,answer,level,paused,done}=game;
  const current=values[selected];
  const remaining=values.filter(n=>!n).length;
  $('level').textContent=labels[level]+(tutorial?' ・練習用':'');
  $('progress').textContent=done?'完成':('残り '+remaining+' マス');
  $('pause').disabled=done;
  $('pause').textContent=paused?'再開':'一時停止';
  $('cover').hidden=!paused;
  $('sudoku-grid').inert=paused;
  $('sudoku-grid').style.visibility=paused?'hidden':'visible';
  for (const id of ['memo','check','erase','hint', 'instant']) $(id).disabled=locked();
  for (const id of ['generate','use-seed','analyze-difficulty']) $(id).disabled=paused;
  $('undo').disabled=locked() || !past.length;
  $('redo').disabled=locked() || !future.length;
  $('memo').setAttribute('aria-pressed',memo);
  $('apply').hidden=!suggestion || locked();
  $('apply').textContent=suggestion?.n?'この数字を入れる':'このマスを消す';
  const related=new Set(peers[selected]);
  cells.forEach((cell,i)=>{
    const n=values[i];
    cell.className='cell';
    cell.tabIndex=i===selected?0:-1;
    cell.classList.toggle('fixed',!!grid[i]);
    cell.classList.toggle('peer',related.has(i));
    cell.classList.toggle('selected',i===selected);
    cell.classList.toggle('same',!!n && current===n);
    cell.classList.toggle('conflict',!!n && peers[i].some(j=>values[j]===n));
    cell.classList.toggle('error',!!n && n!==answer[i] && (checked || $('instant').checked));
    cell.textContent=n || '';
    if (!n && notes[i]) {
      cell.classList.add('notes');
      for (let k=1;k<=9;k++) {
        const mark=document.createElement('span');
        if (notes[i] & (1<<k)) mark.textContent=k;
        cell.append(mark);
      }
    }
    cell.setAttribute('aria-label',locationOf(i)+'、'+(grid[i]?'固定 ':'')+(n || (notes[i]?'候補 '+cell.textContent:'空き')));
    cell.setAttribute('aria-pressed',i===selected);
  });
  pad.forEach((button,i)=>{
    const left=Math.max(0,9-values.filter(n=>n===i+1).length);
    button.lastChild.textContent=paused?'':String(left);
    button.classList.toggle('complete',!paused && !left);
    button.disabled=locked();
    button.setAttribute('aria-label',(i+1)+(paused?'':'、残り'+left+'個'));
  });
  timer();
}
function resetTip() {
  suggestion=null;
  status(game.done?'完成しました。':game.paused?'再開すると続きを解けます。':memo?'メモ中。同じ数字をもう一度押すと候補から外れます。':'マスを選んで数字を入れてください。');
}
function load(g) {
  game=g;
  past.length=future.length=0;
  checked=memo=false;
  selected=Math.max(0,g.values.indexOf(0));
  $('seed-input').value=g.seed;
  resetTip(); draw(); save();
}
function start(level,seed=String(Math.floor(Math.random()*1e9))) {
  const puzzle=Sudoku.generate(seed,level);
  load({...puzzle,level,seed,seconds:0,values:puzzle.grid.slice(),notes:Array(81).fill(0),paused:false,done:false,running:false});
}
function select(i,focus=false) {
  if (game.paused || i<0 || i>80) return;
  selected=i;
  resetTip();
  if (game.grid[i] && !game.done) status('最初からある数字です。同じ数字を強調しています。');
  draw();
  if (focus) cells[i].focus({preventScroll:true});
}
function snapshot() { return {selected,values:game.values.slice(),notes:game.notes.slice()}; }
function move(from,to) {
  if (locked() || !from.length) return;
  to.push(snapshot());
  const state=from.pop();
  game.values=state.values;
  game.notes=state.notes;
  checked=false;
  select(state.selected);
  save();
}
function enter(n,fromHint=false) {
  const i=selected;
  if (locked() || game.grid[i]) return;
  const {values,notes}=game;
  const writingNote=memo && n && !fromHint;
  if (writingNote && values[i]) { status('空きマスに候補をメモできます。'); return; }
  if (!writingNote && values[i]===n && !notes[i]) return;
  past.push(snapshot());
  if (past.length>150) past.shift();
  future.length=0;
  game.running=true;
  checked=false;
  if (writingNote) notes[i]^=1<<n;
  else {
    values[i]=n;
    notes[i]=0;
    for (const j of peers[i]) notes[j]&=~(1<<n);
  }
  game.done=finished(game);
  if (game.done) game.running=false;
  resetTip(); draw(); save();
  if (game.done) {
    $('victory-stats').textContent=labels[game.level]+'　'+$('timer').textContent+'　シード値 '+game.seed;
    $('victory-container').showModal();
  }
}
function pause() {
  if (game.done) return;
  game.paused=!game.paused;
  resetTip(); draw(); save();
}
$('pause').onclick=$('resume').onclick=pause;
$('undo').onclick=()=>move(past,future);
$('redo').onclick=()=>move(future,past);
$('erase').onclick=()=>enter(0);
$('memo').onclick=()=>{ memo=!memo; resetTip(); draw(); };
$('instant').onchange=()=>{ checked=false; draw(); };
$('hint').onclick=()=>{
  suggestion=Sudoku.hint(game.values,game.answer);
  if (!suggestion) return;
  selected=suggestion.i;
  const {n,reason}=suggestion;
  status(locationOf(selected)+'。'+reason+(n?' 入る数字は '+n+' です。':''));
  draw();
};
$('apply').onclick=()=>{ if (suggestion) enter(suggestion.n,true); };
$('check').onclick=()=>{
  checked=true; suggestion=null;
  const mistakes=game.values.filter((n,i)=>n && n!==game.answer[i]).length;
  status(mistakes?'入力と解答が異なるマスは '+mistakes+' か所です。':'ここまで正解です。');
  draw();
};
$('analyze-difficulty').onclick=()=>{
  const blanks=positions.filter(i=>!game.values[i]);
  const singles=blanks.filter(i=>Sudoku.candidates(game.values,i).length===1);
  suggestion=null;
  status('初期の数字は '+game.grid.filter(Boolean).length+' 個。今の入力で候補が一つの空きマスは '+singles.length+' 個です。');
  draw();
};
$('generate').onclick=()=>$('newGame').showModal();
$('next').onclick=()=>{ $('victory-container').close(); $('newGame').showModal(); };
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
for (const level of Object.keys(labels)) $(level).onclick=()=>{
  $('newGame').close(); start(level);
};
$('use-seed').onclick=()=>{
  const seed=$('seed-input').value.trim();
  if (!seed) { status('シード値を入力してください。'); return; }
  if (!game.done && game.running && !confirm('途中の盤面を置き換えますか？')) return;
  start(game.level,seed);
};
$('copy-seed').onclick=async()=>{
  try { await navigator.clipboard.writeText(game.seed); status('プレイ中のシード値をコピーしました。'); }
  catch { $('seed-input').value=game.seed; $('seed-input').select(); status('選択されたシード値をコピーしてください。'); }
};
document.addEventListener('keydown',e=>{
  if (e.isComposing || e.target.closest('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]') || locked()) return;
  const k=e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k!=='z' && k!=='y') return;
    e.preventDefault();
    $(k==='y'||e.shiftKey?'redo':'undo').click();
  } else if (!e.altKey) {
    const step={arrowleft:-1,arrowright:1,arrowup:-9,arrowdown:9}[k];
    if (step) {
      e.preventDefault();
      if (Math.abs(step)===9 || row(selected)===row(selected+step)) select(selected+step,true);
    } else if (/^[0-9]$/.test(k)) enter(Number(k));
    else if (k==='delete' || k==='backspace') { e.preventDefault(); enter(0); }
    else if (k==='m') $('memo').click();
  }
});
const previous=read();
if (previous && (!tutorial || (previous.level==="medium" && previous.seed==="altchan"))) load(previous);
else start('medium',tutorial?'altchan':undefined);
if (tutorial) {
  const note=document.createElement('p');
  note.textContent='練習用の進行はこのタブにだけ保存します。通常の問題はそのまま残ります。';
  $('save-error').after(note);
}
setInterval(()=>{
  if (game.running && !locked() && !document.hidden) {
    game.seconds++;
    timer();
    if (game.seconds%10===0) save();
  }
},1000);
document.addEventListener('visibilitychange',()=>{ if (document.hidden) save(); });
window.addEventListener('pagehide',save);
