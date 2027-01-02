// Exercise the demo through the real loader, key handlers and replay.
const fs = require('node:fs')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const read = file => fs.readFileSync(__dirname + '/../docs/' + file, 'utf8')
const code = ['storage','shape','primitives','lights','cameras','project','references','math','logic','play','history']
  .map(name => read(name + '.js')).join('\n')
const demo = read('playground.js')
const handlers = {}
const window = {addEventListener(name, fn) { handlers[name] = fn }}
const document = {querySelector() { return {} }}
const run = `
;(async () => {
  const project = await loadProject(folderOf(playground()), {run:(p,fn)=>fn(()=>{}),expect(){}})
  globalThis.project = project
  projectItems = project.items
  const scene = project.items.find(i => i.actors)
  const coins = project.logic.find(b => b.name === 'Coins')
  const pick = coins.blocks.find(b => b.kind === 'pick')
  const destroy = coins.blocks.find(b => b.kind === 'destroy')
  const saved = JSON.stringify(scene.actors)
  const ids = (large=false) => playing.actors.filter(a => a.main === 'coin' &&
    (!large || a.values['size.radius'] === .38)).map(a => a.placedId).join(',')
  startGame(scene,()=>{})
  playing.pause(true)
  playing.next()
  assert.equal(ids(true),'13,14,15') // 14 is exactly three metres away.
  dispatch('KeyD')
  playing.next()
  assert(playing.ran.has(destroy.id))
  assert.equal(ids(),'16,17,18')
  handlers.blur()
  playing.next()
  assert(!playing.ran.has(destroy.id))
  playing.back()
  playing.back()
  assert.equal(ids(true),'13,14,15')
  playing.next()
  assert.equal(ids(),'16,17,18')
  playing.back()
  dispatch('ArrowLeft')
  playing.next()
  assert.equal(ids(true),'13,15')
  assert.equal(ids(),'13,14,15,16,17,18')
  assert.equal(JSON.stringify(scene.actors),saved)
  handlers.blur()
  const collect = coins.blocks.find(b => b.kind === 'pressed')
  collect.next = []
  playing.next()
  assert.equal(ids(),'13,14,15,16,17,18')
  collect.next = [destroy.id]
  pick.amount = 0
  dispatch('KeyD')
  playing.next()
  assert.equal(ids(),'13,14,15,16,17,18')
  pick.amount = {main:'hero',value:'reach'}
  handlers.blur()
  console.log('ok    Pick boundary, Destroy, replay, new branch, disconnected and empty selections')
  stopGame()
  startGame(scene,()=>{})
  playing.pause(true)
  dispatch('KeyE')
  playing.next()
  assert.equal(ids(true),'13,14,15,16,17,18')
  dispatch('KeyX')
  playing.next()
  assert.equal(ids(),'13,14,15,16,17,18')
  handlers.blur()
  playing.next()
  dispatch('KeyX')
  playing.next()
  assert.equal(ids(),'13,14,15')
  playing.back()
  assert.equal(ids(),'13,14,15,16,17,18')
  handlers.blur()
  stopGame()
  console.log('ok    expanded radius and inverted selection')
  const inputs = project.logic.find(b => b.name === 'Space')
  const press = inputs.blocks.find(b => b.kind === 'pressed')
  const release = inputs.blocks.find(b => b.kind === 'released')
  startHistory()
  const coinBlocks = () => project.logic.find(b => b.name === 'Coins').blocks
  project.logic = structuredClone(project.logic)
  coinBlocks().find(b => b.kind === 'pick').amount = 7
  coinBlocks().find(b => b.kind === 'destroy').subject = 'hero'
  recordStep(scene)
  moveInHistory(-1)
  assert.equal(coinBlocks().find(b => b.kind === 'pick').amount.value,'reach')
  assert.equal(coinBlocks().find(b => b.kind === 'destroy').subject,'coin')
  moveInHistory(1)
  assert.equal(coinBlocks().find(b => b.kind === 'pick').amount,7)
  assert.equal(coinBlocks().find(b => b.kind === 'destroy').subject,'hero')
  moveInHistory(-1)
  project.logic = structuredClone(project.logic)
  project.logic.find(b => b.name === 'Space').blocks[0].key = 'KeyZ'
  recordStep(scene)
  const binding = () => project.logic.find(b => b.name === 'Space').blocks[0].key
  moveInHistory(-1)
  assert.equal(binding(),'Space')
  moveInHistory(1)
  assert.equal(binding(),'KeyZ')
  moveInHistory(-1)
  const held = {id:999,kind:'held',key:'Space',x:0,y:240,next:[]}
  inputs.blocks.push(held)
  startGame(scene,()=>{})
  playing.pause(true)
  function key(type, repeat=false) {
    handlers[type]({type,repeat,code:'Space',key:' ',target:{matches:()=>true},preventDefault(){},stopImmediatePropagation(){}})
  }
  const down = () => key('keydown')
  const up = () => key('keyup')
  function step(flags, presses, releases, y) {
    playing.next()
    const hero = playing.actors[0].values
    assert.equal([press,held,release].map(b => Number(playing.ran.has(b.id))).join(''),flags)
    assert.equal(hero.presses,presses)
    assert.equal(hero.releases,releases)
    assert.equal(playing.actors[2].values['position.y'],y)
    assert.equal(playing.wrong.size,0)
  }
  down()
  step('110',1,0,3)
  key('keydown',true)
  step('010',1,0,3)
  up()
  step('001',1,1,1)
  down()
  up()
  step('111',2,2,1)
  up()
  step('000',2,2,1)
  for(let i=0;i<5;i++) playing.back()
  step('110',1,0,3)
  step('010',1,0,3)
  step('001',1,1,1)
  step('111',2,2,1)
  playing.back()
  down()
  step('110',2,1,3)
  assert.equal(playing.lastStep,playing.step)
  handlers.blur()
  step('001',2,2,1)
  down()
  up()
  down()
  step('111',3,3,1)
  step('010',3,3,1)
  function dispatch(code, options={}) {
    let prevented = false
    handlers.keydown({type:'keydown', code, key:code, target:{matches:()=>true},
      preventDefault(){prevented=true}, stopImmediatePropagation(){}, ...options})
    return prevented
  }
  assert.equal(dispatch('KeyS',{ctrlKey:true}),true)
  assert.equal(dispatch('KeyR',{metaKey:true}),true)
  assert.equal(dispatch('F5'),true)
  assert.equal(dispatch('F8'),false)
  assert.equal(dispatch('Tab'),false)
  assert.equal(dispatch('KeyX',{target:{matches:()=>false}}),false)
  assert.equal(heldKeys.has('KeyX'),false)
  handlers.blur()
  for (const code of ['Escape','F8','Tab','ShiftRight','NumpadEnter']) {
    press.key = release.key = held.key = code
    assert.equal(dispatch(code),true)
    playing.next()
    assert(playing.ran.has(press.id) && playing.ran.has(held.id))
    handlers.focusout({target:{matches:()=>true}})
    playing.next()
    assert(playing.ran.has(release.id))
  }
  console.log('ok    shortcut capture, focus loss and special keys')
  console.log('ok    press, hold, repeat, release, tap, replay, branch, blur, bindings')
})()`
vm.runInNewContext(code+'\n'+demo+'\n'+run,{assert,fs,console,window,document,handlers,performance,TextEncoder,TextDecoder,structuredClone,requestAnimationFrame(){},find(){}})
