import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCacheMode,classifyResponse,cacheDiagnosticsScript} from './https-cache-investigation.mjs';
test('cache investigation has no arbitrary environment or development mode',()=>{
  for(const mode of [undefined,'cold','warm','publication','secure'])validateCacheMode(mode);
  for(const mode of ['development','skip-guard','http://localhost:3000',''])assert.throws(()=>validateCacheMode(mode));
});
test('visible unavailable HTML is distinguished from successful HTTP status',()=>{
  const row=classifyResponse('/en',200,'<main><div class="content-state"><a class="text-link" href="">Retry</a></div></main>');
  assert.equal(row.state,'unavailable');assert.equal(row.project,false);
});
test('public marker detection does not confuse private embedded payloads with visible content',()=>{
  const row=classifyResponse('/en',200,'<main>Empty</main><script>Synthetic Rehearsal Project; Phase6C07A Draft Only</script>');
  assert.equal(row.project,false);assert.equal(row.deliveredProject,true);assert.equal(row.draft,true);
});
test('streamed cards outside main count as delivered markup, never as absent private data',()=>{
  const row=classifyResponse('/en/projects',200,'<main>Loading</main><div hidden id="S:0"><article class="project-card">Synthetic Rehearsal Project</article></div>');
  assert.equal(row.project,false);assert.equal(row.projectCard,true);assert.equal(row.streamedCard,true);assert.equal(row.deliveredProject,true);
});
test('sitemap outage and valid published listing are separately classified',()=>{
  assert.equal(classifyResponse('/sitemap.xml',500,'Error').state,'error');
  assert.equal(classifyResponse('/sitemap.xml',200,'<loc>https://portfolio.example.invalid/en/projects/rehearsal-project</loc>').project,true);
});
test('completed streamed detail main is not hidden by the earlier loading main',()=>{
  const row=classifyResponse('/en/projects/fixture',200,'<main>Loading</main><div hidden><main><h1>Synthetic Rehearsal Project</h1></main></div>');
  assert.equal(row.project,true);
});
test('an HTTP error without an unavailable component is not classified as content',()=>{
  assert.equal(classifyResponse('/en',500,'<main>Error</main>').state,'error');
});
test('diagnostics are syntactically valid read-only code without environment serialization',()=>{
  assert.doesNotThrow(()=>new Function(cacheDiagnosticsScript));
  assert.ok(!/process\.env|writeFile|unlink|rmSync|exec/.test(cacheDiagnosticsScript));
});
