const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../puzzle.js');
const fixtures=require('node:fs').readFileSync(__dirname+'/original-seeds.txt','utf8').trim().split('\n');
for (const line of fixtures) {
  const [level,seed,original]=line.split(' ');
  test(level+' / '+seed+' matches the original and has one solution',()=>{
    const {grid,answer}=S.generate(seed,level);
    assert.equal(grid.join(''),original);
    assert.ok(S.unique(grid));
    for (const unit of S.units) assert.equal(unit.map(i=>answer[i]).sort().join(''),'123456789');
    const board=grid.slice();
    for (let step=0;step<81 && board.includes(0);step++) {
      const {i,n}=S.hint(board,answer);
      assert.equal(board[i],0);
      assert.equal(n,answer[i]);
      board[i]=n;
    }
    assert.deepEqual(board,answer);
  });
}
test('duplicates and underdetermined grids are rejected',()=>{
  const empty=Array(81).fill(0);
  assert.equal(S.unique(empty),false);
  empty[0]=empty[1]=8;
  assert.equal(S.unique(empty),false);
});
test('tutorial and wrong input',()=>{
  const {grid,answer}=S.generate('altchan','medium');
  assert.deepEqual([44,62,26,35].map(i=>answer[i]),[9,2,8,6]);
  grid[44]=7;
  assert.equal(S.hint(grid,answer).i,44);
  assert.equal(S.hint(grid,answer).n,0);
});
