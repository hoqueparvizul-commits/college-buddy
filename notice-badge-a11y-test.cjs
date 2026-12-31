const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function fixture(path,reminders,reads){
 const src=fs.readFileSync(path,'utf8'),start=src.indexOf('function render(){'),end=src.indexOf('let liquidMotionToken=',start);
 assert(start>=0&&end>start);
 const attributes=new Map([['aria-label','Notifications']]);
 const els=new Map();
 const $=id=>{if(!els.has(id))els.set(id,{innerHTML:'',disabled:false,classList:{toggle(){}},setAttribute:(k,v)=>{if(id==='bell')attributes.set(k,v)},removeAttribute:k=>{if(id==='bell')attributes.delete(k)}});return els.get(id)};
 const c={document:{body:{classList:{toggle(){}}}},$,accountEditable:true,tab:'home',setTheme(){},setRail(){},icon:k=>'<svg>'+k+'</svg>',notices:()=>reminders,state:{readNotices:reads},storageFailed:false,updateAccountPanel(){},home:()=>'',subjects:()=>'',calendar:()=>'',analytics:()=>'',settingsPage:()=>'',accountPage:()=>'',profilePage:()=>'',reportPage:()=>'',correctionsPage:()=>''};
 vm.createContext(c);vm.runInContext(src.slice(start,end)+'\nrender()',c);
 return {attrs:attributes,els,c,rerender(){vm.runInContext('render()',c)}};
}
const before=fixture(process.argv[2],[{id:'a'}],[]);
assert(before.els.get('bell').innerHTML.includes('badge-dot'));
assert.equal(before.attrs.get('aria-description'),undefined);
const current=fixture('index.html',[{id:'a'},{id:'b'}],['a']);
assert.match(current.els.get('bell').innerHTML,/badge-dot" aria-hidden="true"/);
assert.equal(current.attrs.get('aria-description'),'Unread attendance reminders');
assert.equal(current.attrs.get('aria-label'),'Notifications');
current.c.state.readNotices.push('b');current.rerender();assert(!current.els.get('bell').innerHTML.includes('badge-dot'));assert(!current.attrs.has('aria-description'));
current.c.state.readNotices=[];current.rerender();assert(current.attrs.has('aria-description'));current.c.accountEditable=false;current.rerender();assert(!current.attrs.has('aria-description'));assert(current.els.get('bell').disabled);
const empty=fixture('index.html',[],[]);assert(!empty.attrs.has('aria-description'));
console.log('PASS actual v59 render exposes visual unread indicator only; corrected accessible description, read/no reminders, signout, stable icon name; no data writes.');
