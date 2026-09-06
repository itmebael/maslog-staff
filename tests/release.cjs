const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const writes=[];
const ctx={MaslogConfig:{getSession:()=>({role:'staff'}),getClient:()=>({from:table=>({update:patch=>({eq:(key,id)=>({select:()=>({single:async()=>{writes.push({table,patch,id});return {data:{id}};}})})})})})}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('maslog-db.js','utf8'),ctx);
(async()=>{
 await ctx.MaslogDB.releaseRental({bookingId:1,key:'property:2'});
 await ctx.MaslogDB.releaseRental({bookingId:1,key:'partnership:3'});
 await ctx.MaslogDB.releaseRental({walkInItemId:5,key:'property:2'});
 assert.equal(JSON.stringify(writes),JSON.stringify([
 {table:'bookings',patch:{property_released:true},id:1},
 {table:'bookings',patch:{partnership_released:true},id:1},
 {table:'walk_in_items',patch:{rental_released:true},id:5}]));
 ctx.MaslogConfig.getSession=()=>({role:'client'});
 await assert.rejects(()=>ctx.MaslogDB.releaseRental({bookingId:1,key:'property:2'}));
 console.log('PASS: independent online property/partnership release, walk-in release, unchanged sale status, client UI restriction');
})().catch(e=>{console.error(e);process.exitCode=1});
