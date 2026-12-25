// TEST ONLY. Output SQL with fake local sessions, never apply to remote D1.
import {initialState} from '../src/model.ts'
import {collections,idOf} from '../src/sync-model.ts'
import {createHash} from 'node:crypto'
const q=(v:string)=>"'"+v.replaceAll("'","''")+"'"
const s=initialState()
console.log('INSERT INTO workspace_meta VALUES (1,0);')
for(const k of collections)for(const v of s[k] as any[])console.log(`INSERT INTO workspace_items VALUES (${q(k)},${q(idOf(k,v))},${q(JSON.stringify(v))});`)
for(const [i,u] of s.users.entries()){const t=String(i+1).repeat(64),hash=createHash('sha256').update(t).digest('hex'),sub='test-google-sub-'+u.id;console.log(`INSERT INTO google_identities VALUES (${q(u.id)},${q(u.email)},${q(sub)});`);console.log(`INSERT INTO sessions VALUES (${q(hash)},${q(u.id)},${q(u.email)},${q(sub)},${Date.now()+3600_000});`)}
