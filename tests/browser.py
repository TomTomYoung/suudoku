"""Run with Python Playwright and its Chromium browser."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
import os

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root)))
Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'


def exercise(page):
    page.goto(url)
    page.locator('#seed-input').fill('altchan')
    page.click('#use-seed')
    page.locator('.cell').nth(44).tap()
    page.locator('#seed-input').press_sequentially('123')
    page.press('#seed-input','Backspace')
    assert page.evaluate('game.values[44]===0')
    page.click('#memo')
    page.click('[data-number="9"]')
    assert page.evaluate('game.notes[44]===512')
    page.click('#memo')
    page.click('[data-number="9"]')
    assert page.evaluate('game.values[44]===9')
    page.click('#undo')
    assert page.evaluate('game.values[44]===0 && game.notes[44]===512')
    page.click('#redo')
    page.click('#pause')
    assert page.is_disabled('#hint') and not page.is_visible('#sudoku-grid')
    page.reload()
    assert page.is_visible('#cover')
    page.click('#resume')
    assert page.evaluate('game.values[44]===9')
    page.click('#hint')
    assert page.is_visible('#apply')
    assert page.evaluate('game.values.filter(Boolean).length===32')
    page.click('#apply')
    assert page.evaluate('game.values.filter(Boolean).length===33')
    page.goto(url+'?lesson=altchan')
    assert page.evaluate('game.values[44]===0 && game.seed==="altchan"')
    page.goto(url)
    assert page.evaluate('game.values[44]===9')

    # Recreate the v2 data format, then remove the v3 slot after pagehide has fired.
    page.evaluate("""()=>{
        const rows=a=>Array.from({length:9},(_,i)=>a.slice(i*9,i*9+9));
        localStorage.setItem('sudoku-pro-state-v2',JSON.stringify({
            grid:rows(game.grid),solution:rows(game.answer),userGrid:rows(game.values),
            seconds:78,running:true,difficulty:game.level,currentSeed:game.seed,paused:true
        }));
    }""")
    page.goto(url+'board.css')
    page.evaluate("localStorage.removeItem('suudoku.game.v3')")
    page.goto(url)
    assert page.evaluate('game.paused && game.seconds===78 && game.values[44]===9')
    page.click('#resume')
    page.evaluate("""()=>{
        for(const i of positions) if(!game.values[i]) {
            select(i); enter(game.answer[i]);
        }
    }""")
    assert page.is_visible('#victory-container')
    page.click('#victory-close')
    page.keyboard.press('Delete')
    assert page.evaluate('game.done && !game.values.includes(0) && !game.running')
    page.reload()
    assert page.evaluate('game.done && !game.running')
    page.click('#generate')
    page.click('#hard')
    assert page.evaluate("game.level==='hard' && !game.done && Sudoku.unique(game.grid)")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    errors = []
    for width in (320, 375, 768, 1280):
        page = browser.new_page(viewport={'width':width,'height':800}, has_touch=True, is_mobile=width<760)
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        exercise(page)
        assert page.evaluate('document.documentElement.scrollWidth') == width
        assert not errors, errors
        print('Sudoku controls, saves and completion OK', width)
        page.close()
    browser.close()
server.shutdown()
