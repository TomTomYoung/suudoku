'use strict';
// Keep the original RNG and the order of filling, swapping and removing cells.
// Only the uniqueness check may change its traversal order without changing seeds.
const Sudoku = (() => {
const digits = [1,2,3,4,5,6,7,8,9];
const positions = Array.from({length:81}, (_,i)=>i);
const row = i=>Math.floor(i/9);
const col = i=>i%9;
const box = i=>Math.floor(i/27)*3+Math.floor(col(i)/3);
const units = [row,col,box].flatMap(fn => digits.map(n=>positions.filter(i=>fn(i)===n-1)));
const peers = positions.map(i=>Array.from(new Set([units[row(i)],units[9+col(i)],units[18+box(i)]].flat())).filter(j=>j!==i));
function isSafe(board,r,c,n) {
    for (const i of peers[r*9+c]) if (board[row(i)][col(i)]===n) return false;
    return true;
}
function findEmpty(board) {
    for (let r=0;r<9;r++) for (let c=0;c<9;c++) if (!board[r][c]) return [r,c];
}
class SeededRandom {
    constructor(seed) {
        this.seed = this.hash(seed);
    }
    hash(seed) {
        let str = seed.toString();
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) - hash) + str.charCodeAt(i);
            hash |= 0;
        }
        return Math.abs(hash);
    }
    random() {
        const x = Math.sin(this.seed++) * 10000;
        return x - Math.floor(x);
    }
    randomInt(min, max) {
        return Math.floor(this.random() * (max - min + 1)) + min;
    }
}

function solveSudoku(board, rng = null) {
    const empty = findEmpty(board);
    if (!empty) return true;
    const [r, c] = empty;

    let nums = digits;
    if (rng) nums = seededShuffle(nums, rng);

    for (let n of nums) {
        if (isSafe(board, r, c, n)) {
            board[r][c] = n;
            if (solveSudoku(board, rng)) return true;
            board[r][c] = 0;
        }
    }
    return false;
}

function seededShuffle(array, rng) {
    const newArr = [...array];
    for (let i = newArr.length - 1; i > 0; i--) {
        const j = rng.randomInt(0, i);
        [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
    }
    return newArr;
}

function shuffleSudoku(grid, rng) {
    // 3x3ブロック内での入れ替え
    const swapInBlock = (isRow) => {
        for (let block = 0; block < 3; block++) {
            const base = block * 3;
            const a = base + rng.randomInt(0, 2);
            let b = base + rng.randomInt(0, 2);
            if (a === b) b = base + ((b + 1) % 3);
            for (let i = 0; i < 9; i++) {
                if (isRow) {
                    [grid[a][i], grid[b][i]] = [grid[b][i], grid[a][i]];
                } else {
                    [grid[i][a], grid[i][b]] = [grid[i][b], grid[i][a]];
                }
            }
        }
    };

    // ブロックの入れ替え
    const swapBlocks = (isRow) => {
        const first = rng.randomInt(0, 2);
        let second = rng.randomInt(0, 2);
        if (first === second) second = (second + 1) % 3;
        for (let offset = 0; offset < 3; offset++) {
            const a = first * 3 + offset;
            const b = second * 3 + offset;
            for (let i = 0; i < 9; i++) {
                if (isRow) {
                    [grid[a][i], grid[b][i]] = [grid[b][i], grid[a][i]];
                } else {
                    [grid[i][a], grid[i][b]] = [grid[i][b], grid[i][a]];
                }
            }
        }
    };

    swapInBlock(true);
    swapInBlock(false);
    swapBlocks(true);
    swapBlocks(false);
}

// Count up to two solutions, always branching on the smallest candidate set.
function unique(grid) {
    const masks=new Uint16Array(27);
    const ids=i=>[row(i),9+col(i),18+box(i)];
    const empty=[];
    for (const i of positions) {
        if (!grid[i]) { empty.push(i); continue; }
        const bit=1<<grid[i];
        for (const k of ids(i)) {
            if (masks[k]&bit) return false;
            masks[k]|=bit;
        }
    }
    function count(start) {
        if (start===empty.length) return 1;
        let chosen, candidates, min=10;
        for (let j=start;j<empty.length;j++) {
            const i=empty[j];
            const bits=0x3fe & ~(masks[row(i)]|masks[9+col(i)]|masks[18+box(i)]);
            if (!bits) return 0;
            let n=0;
            for (let b=bits;b;b&=b-1) n++;
            if (n<min) { chosen=j; min=n; candidates=bits; }
        }
        [empty[chosen],empty[start]]=[empty[start],empty[chosen]];
        const keys=ids(empty[start]);
        let total=0;
        while (candidates && total<2) {
            const bit=candidates & -candidates;
            candidates ^= bit;
            for (const k of keys) masks[k]|=bit;
            total+=count(start+1);
            for (const k of keys) masks[k]^=bit;
        }
        [empty[chosen],empty[start]]=[empty[start],empty[chosen]];
        return total;
    }
    return count(0)===1;
}
function generate(seed, level) {
    const rng=new SeededRandom(seed);
    const board=digits.map(()=>Array(9).fill(0));
    solveSudoku(board,rng);
    shuffleSudoku(board,rng);
    const answer=board.flat(), grid=answer.slice();
    let left={easy:40,medium:50,hard:58}[level];
    for (const i of seededShuffle(positions,rng)) {
        grid[i]=0;
        if (unique(grid)) left--;
        else grid[i]=answer[i];
        if (!left) break;
    }
    return {grid,answer};
}
function candidates(board,i) {
    return digits.filter(n=>!peers[i].some(j=>board[j]===n));
}
function hint(board,answer) {
    const error=positions.find(i=>board[i] && board[i]!==answer[i]);
    if (error!==undefined) return {i:error,n:0,reason:'入力した数字をもう一度確認してください。'};
    const options=board.map((n,i)=>n?[]:candidates(board,i));
    const single=options.findIndex(a=>a.length===1);
    if (single!==-1) return {i:single,n:options[single][0],reason:'同じ行・列・ブロックにある数字を除くと、候補は一つです。'};
    for (const [k,unit] of units.entries()) {
        for (const n of digits) {
            const found=unit.filter(i=>options[i].includes(n));
            if (found.length!==1) continue;
            const area=k<9?(k+1)+'行目':k<18?(k-8)+'列目':'太枠内';
            return {i:found[0],n,reason:area+'で '+n+' を置けるのは、このマスだけです。'};
        }
    }
    const i=positions.filter(i=>!board[i]).sort((a,b)=>options[a].length-options[b].length)[0];
    if (i!==undefined) return {i,n:answer[i],reason:'候補は '+options[i].join('・')+'。一手で絞れないため、解答を参照します。'};
}
return {generate, unique, positions, peers, units, candidates, hint, row, col};
})();
if (typeof module!=='undefined') module.exports=Sudoku;
