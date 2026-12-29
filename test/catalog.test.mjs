import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {searchSkills,getSkillDetails,readSkillReference,getInstallGuide,catalogInfo} from '../src/catalog.mjs';
const sha='4df37d1ee108d9b9e1ba8616a41b341116273690';
const hash=s=>createHash('sha256').update(s).digest('hex');
test('exact 26 canonical public names, pinned provenance, 105 references',()=>{
 const i=catalogInfo(); assert.equal(i.skillCount,26);assert.equal(i.referenceCount,105);assert.equal(i.sourceCommit,sha);
 const r=searchSkills({query:'',limit:26});assert.equal(r.total,26);assert.equal(r.skills.length,26);assert.equal(new Set(r.skills.map(s=>s.name)).size,26);
 for(const s of r.skills){assert.match(s.name,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);assert.ok(s.sourceUrl.includes(sha))}
});
test('search precise name first, case and Unicode normalization, bounded output',()=>{
 const r=searchSkills({query:'TOKEN economy',limit:4});assert.equal(r.skills[0].name,'token-economy');assert.ok(r.skills.length<=4);
 assert.equal(searchSkills({query:'zzzzNoMatchXYZ',limit:5}).total,0);
 assert.throws(()=>searchSkills({query:'x'.repeat(201),limit:5}),/query/i);
 assert.throws(()=>searchSkills({query:'token',limit:27}),/limit/i);
});
test('details and references exact content digest, version and source URL',()=>{
 const s=getSkillDetails({skill_name:'token-economy'});assert.equal(s.name,'token-economy');assert.ok(s.content.includes('# Token Economy'));assert.equal(s.sha256,hash(s.content));assert.ok(s.references.some(r=>r.path==='references/recipes.md'));
 const r=readSkillReference({skill_name:'token-economy',reference_path:'references/recipes.md'});
 assert.equal(r.sha256,hash(r.content));assert.ok(r.sourceUrl.endsWith('/skills/token-economy/references/recipes.md'));
});
test('reject unknown names, traversal, absolute path, URL, encoded traversal, prototype keys',()=>{
 for(const s of ['../memory','__proto__','constructor','unknown','TOKEN-ECONOMY'])assert.throws(()=>getSkillDetails({skill_name:s}),/skill/i);
 for(const p of ['../SKILL.md','/etc/passwd','https://example.com/a','references/%2e%2e/SKILL.md','references\\recipes.md','references/missing.md','__proto__'])assert.throws(()=>readSkillReference({skill_name:'token-economy',reference_path:p}),/reference/i);
});
test('install guidance exact supported targets and local-only instructions',()=>{
 for(const t of ['agents','codex','claude','cline','cursor','copilot','gemini','windsurf']){
 const r=getInstallGuide({target:t});assert.equal(r.target,t);assert.equal(r.cliVersion,'0.3.0');assert.ok(r.sourceUrl.includes('48c637eb'));assert.ok(r.commands.some(x=>x.includes('orchnes validate')));assert.ok(r.commands.includes('git checkout --detach '+sha));assert.ok(r.commands.includes('git rev-parse HEAD'));assert.ok(r.commands.some(x=>x.includes('--target '+t)));assert.ok(r.notes.includes('No commands are executed'));
 }
 assert.throws(()=>getInstallGuide({target:'shell; rm -rf /'}),/target/i);assert.throws(()=>getInstallGuide({target:'antigravity'}),/target/i);
});

test('compatibility evidence links and actual dated limits', async()=>{
 const {getCompatibility}=await import('../src/catalog.mjs');
 const r=getCompatibility();assert.equal(r.sourceCommit,sha);assert.equal(r.sha256,hash(r.content));
 assert.ok(r.content.includes('Google Antigravity CLI 1.6.5'));assert.ok(r.content.includes('GitHub Copilot CLI 1.0.129'));assert.ok(r.content.includes('not a marketplace listing, model execution'));
 assert.ok(r.sourceUrl.endsWith('/docs/COMPATIBILITY.md'));
});
