function playground() {
  const name = 'Astra range'
  const mains = {
    coin:{file:'sphere',color:'#ffca28',size:{radius:.22}},
    hero:{file:'capsule',color:'#7a5cff',variables:{reach:3,goingX:0,goingZ:0,presses:0,releases:0}},
    floor:{file:'plane',color:'#8a9a86',size:{width:20,height:20},rotation:{x:-90}},
    tower:{file:'box',color:'#ee6439',size:{height:2}},
    step:{file:'box',color:'#ffc650',size:{width:2,height:.5}},
    ball:{file:'sphere',color:'#32caff'},pillar:{file:'cylinder',color:'#ef325d',size:{height:1.6}},
    cone:{file:'cone',color:'#565fee'},sun:{file:'sun',strength:.55},
    bulb:{file:'bulb',strength:4},camera:{file:'camera',rotation:{x:-35.31}}
  }
  const actors = []
  function place(main,x,y,z,extra={}) {
    actors.push({id:actors.length+1,main,position:{x,y,z},...extra})
  }
  place('hero',0,.5,0)
  place('floor',0,0,0,{locked:true})
  place('tower',-3,1,-2)
  place('step',0,.25,-4)
  place('ball',2,.5,-3)
  place('pillar',3,.8,2)
  place('cone',-2,.5,3)
  place('sun',0,6,0)
  place('bulb',-2,2,0,{name:'Warm bulb',color:'#ffac62'})
  place('bulb',2,2,-2,{name:'Blue bulb',color:'#679aff'})
  place('bulb',0,2,3,{name:'Pink bulb',color:'#ff7599'})
  place('camera',0,9,12)
  for (const [x,z] of [[-1,1],[3,0],[0,-2],[5,1],[-5,2],[1,5]]) place('coin',x,.5,z)
  const boxes=[]
  let id=0
  function box(name,x,y) {
    boxes.push({id:++id,name,x,y,blocks:[]})
  }
  function block(kind,x,y,data={}) {
    const item={id:++id,kind,x,y,next:[],...data}
    boxes.at(-1).blocks.push(item)
    return item
  }
  const path=(value,main='hero')=>({main,value})
  const set=(x,y,target,value)=>block('set',x,y,{target,value})
  const held=(x,y,key)=>block('held',x,y,{key})
  box('Controls',264,0)
  set(12,12,path('goingX'),0)
  set(12,36,path('goingZ'),0)
  ;['Up','Down','Left','Right'].forEach((key,i)=>{
    const y=84+i*24
    held(12,y,'Arrow'+key).next.push(set(228,y,path(i<2?'goingZ':'goingX'),i%2?1:-1).id)
  })
  box('Movement',264,240)
  for (const [i,axis] of ['x','z'].entries()) {
    block('add',12,12+i*24,{target:path('position.'+axis),amount:[path('going'+axis.toUpperCase()),'*',.05]})
  }
  box('Edges',264,360)
  for (let i=0;i<4;i++) {
    const y=12+i*48
    const target=path(i<2?'position.x':'position.z')
    const half=[path(i<2?'size.width':'size.height','floor'),'/',2]
    const value=i%2?['-',...half,'+',path('size.radius')]:[...half,'-',path('size.radius')]
    block('if',12,y,{target,test:i%2?'less':'more',value,nextFalse:[]}).next.push(set(600,y,target,value).id)
  }
  box('Camera',264,624)
  for (const [i,axis] of ['x','y','z'].entries()) {
    const field='position.'+axis
    set(12,12+24*i,path(field,'camera'),i?[path(field),'+',i===1?8.5:12]:path(field))
  }
  box('Gates',864,0)
  const lift=(x,y,main,value)=>set(x,y,path('position.y',main),value)
  lift(12,12,'ball',.5)
  lift(12,36,'cone',.5)
  lift(12,60,'pillar',.8)
  const a=held(12,108,'KeyA'), s=held(12,132,'KeyS')
  const both=block('and',228,108), either=block('or',228,204)
  a.next.push(both.id,either.id)
  s.next.push(both.id,either.id)
  both.next.push(lift(336,108,'ball',2.5).id)
  either.next.push(lift(336,204,'cone',2.5).id)
  const neither=block('not',336,252)
  either.next.push(neither.id)
  neither.next.push(lift(444,252,'pillar',2.8).id)
  box('Space',864,360)
  for (const [kind,counter,y,height] of [['pressed','presses',12,3],['released','releases',60,1]]) {
    const input=block(kind,12,y,{key:'Space'})
    const add=block('add',204,y,{target:path(counter),amount:1})
    input.next.push(add.id)
    add.next.push(lift(516,y,'tower',height).id)
  }
  box('Range',864,528)
  set(12,12,path('reach'),3)
  held(12,48,'KeyE').next.push(set(240,48,path('reach'),6).id)
  box('Coins',864,684)
  const radius=path('size.radius','coin')
  set(12,12,radius,.22)
  const near=block('pick',12,60,{subject:'coin',center:1,amount:path('reach')})
  const grow=set(492,60,radius,.38)
  const collect=block('pressed',816,60,{key:'KeyD'})
  near.next.push(grow.id)
  grow.next.push(collect.id)
  collect.next.push(block('destroy',1032,60,{subject:'coin'}).id)
  const outside=block('not',492,132)
  const clear=block('pressed',816,132,{key:'KeyX'})
  near.next.push(outside.id)
  outside.next.push(clear.id)
  clear.next.push(block('destroy',1032,132,{subject:'coin'}).id)
  const records={
    'project.json':{format:5,name,firstScene:'room',scenes:['room'],actors:Object.keys(mains),models:[],nextId:actors.length+1,stepsPerSecond:60},
    'scenes/room.json':{name:'Room',actors,step:{x:0,y:0,boxes:boxes.map(b=>b.id)}},
    'logic.json':{boxes}
  }
  for(const [key,data] of Object.entries(mains)) records['actors/'+key+'.json']={name:key[0].toUpperCase()+key.slice(1),...data}
  return Object.fromEntries(Object.entries(records).map(([file,data])=>[file,new TextEncoder().encode(JSON.stringify(data))]))
}
