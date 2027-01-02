// Run with node tests/gates.js
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const source = ['math', 'logic', 'history', 'play'].map(name => readFileSync(__dirname + '/../docs/' + name + '.js', 'utf8')).join('\n')
const test = `
const block = (id, kind, next, extra = {}) => ({ id, kind, x: 0, y: id * 24, next, ...extra })
const key = (id, to) => block(id, 'held', [to], { key: 'Key' + id })
const invert = (id, to) => block(id, 'not', [to])
const count = block(9, 'add', [], { target: {main:'hero',value:'hits'}, amount:1 })
const box = { id: 20, name:'Test', x:0, y:0, blocks:[] }
const scene = { step:{boxes:[20]}, actors:[{main:'hero',placedId:1}] }
const project = { logic:[box], stepsPerSecond:60 }
const projectItems = [scene]
const mainOf = () => ({})
const valuesOf = () => ({hits:0})
const ownVariables = () => []
const isOwn = () => false
const canBeNegative = () => true
const freshValues = {number:0}, signValues = [], canBeVariable = () => true
const find = () => null
const checks = {checkKeys(){},checkName(){},checkId(){}}
function verify(blocks, expected) {
  box.blocks = [...blocks,count]
  checkLogic(JSON.parse(JSON.stringify([box])), 'logic.json', checks)
  assert.equal(new Set(logicOrder(box)).size, box.blocks.length)
  startGame(scene, () => {})
  playing.pause(true)
  const hits = () => playing.actors[0].values.hits
  const snapshots = [0]
  for (let mask=0; mask<8; mask++) {
    heldKeys.clear()
    for (let i=0;i<3;i++) if (mask & (1<<i)) heldKeys.add('Key'+(i+1))
    playing.next()
    assert.equal(hits(),snapshots.at(-1)+Number(expected[mask]))
    snapshots.push(hits())
  }
  heldKeys.clear()
  for (let i=7;i>=0;i--) { playing.back(); assert.equal(hits(),snapshots[i]) }
  for (let i=1;i<=8;i++) { playing.next(); assert.equal(hits(),snapshots[i]) }
}
const keys = [key(1,4),key(2,4),key(3,4)]
verify([...keys,block(4,'or',[9])],'01111111')
verify([...keys,block(4,'and',[9])],'00000001')
verify([...keys,block(4,'and',[5]),invert(5,9)],'11111110')
verify([...keys,block(4,'or',[5]),invert(5,9)],'10000000')
verify([key(1,4),key(2,5),key(3,6),invert(4,7),invert(5,7),invert(6,7),block(7,'and',[9])],'10000000')
verify([invert(1,9)],'00000000')
verify([key(1,2),key(2,3),invert(3,9)],'01000100')
// A shared successor of both exits is reached once, after both paths.
const question = block(1,'if',[2],{target:{main:'hero',value:'hits'},test:'is',value:0,nextFalse:[3]})
verify([question,key(2,4),key(3,4),block(4,'or',[9])],'00101111')
box.blocks = [...keys,block(4,'and',[9]),count]
assert.equal(canConnect(box,count,keys[0]),false)
assert.throws(()=>checkLogic([{...box,blocks:[...keys, invert(4,9),count]}],'logic.json',checks))
startHistory()
project.logic=structuredClone(project.logic)
unlink(project.logic[0],4,{from:2,exit:'next'})
recordStep(scene)
const wires=()=>inputsOf(project.logic[0],{id:4}).map(s=>s.from).join()
assert.equal(wires(),'1,3')
moveInHistory(-1)
assert.equal(wires(),'1,2,3')
moveInHistory(1)
assert.equal(wires(),'1,3')
console.log('ok    gates, NAND, both all-false forms, replay, connections and undo/redo')
`
vm.runInNewContext(source+'\n'+test, {assert,console,structuredClone,performance,requestAnimationFrame(){},window:{addEventListener(){}}})
