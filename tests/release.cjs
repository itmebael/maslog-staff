const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const writes=[];
let checkedIn = true;
let bookingDate = '2999-01-01';
const ctx={MaslogConfig:{getSession:()=>({role:'staff'}),getClient:()=>({from:table=>({
 select:()=>({eq:()=>({single:async()=>({data:{booking_date:bookingDate,booking_status:'confirmed'}})})}),
 update:patch=>({eq:(key,id)=>({select:()=>({single:async()=>{writes.push({table,patch,id});return {data:{id}};}})})})
})})}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('maslog-db.js','utf8'),ctx);
ctx.MaslogDB.hasValidQrVerification = async () => checkedIn;
(async()=>{
 await ctx.MaslogDB.releaseRental({bookingId:1,key:'property:2'});
 await ctx.MaslogDB.releaseRental({bookingId:1,key:'partnership:3'});
 await ctx.MaslogDB.releaseRental({walkInItemId:5,key:'property:2'});
 assert.equal(JSON.stringify(writes),JSON.stringify([
 {table:'bookings',patch:{property_released:true},id:1},
 {table:'bookings',patch:{partnership_released:true},id:1},
 {table:'walk_in_items',patch:{rental_released:true},id:5}]));
 checkedIn = false;
 await assert.rejects(()=>ctx.MaslogDB.releaseRental({bookingId:1,key:'property:2'}), /has not checked in/);
 assert.equal(writes.length,3,'Unverified customers retain their cottage reservation');
 bookingDate = '2000-01-01';
 await ctx.MaslogDB.releaseRental({bookingId:1,key:'property:2'});
 assert.equal(writes.length,4,'Expired bookings can release without check-in');
 ctx.MaslogConfig.getSession=()=>({role:'client'});
 await assert.rejects(()=>ctx.MaslogDB.releaseRental({bookingId:1,key:'property:2'}));
 console.log('PASS: independent online property/partnership release, walk-in release, unchanged sale status, client UI restriction');
})().catch(e=>{console.error(e);process.exitCode=1});
