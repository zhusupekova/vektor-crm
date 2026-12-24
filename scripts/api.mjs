import { cpSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import * as inputs from '../src/shared/validation.ts';

const dir = 'dist/api-docs/';
mkdirSync(dir, { recursive: true });
for (const name of ['swagger-ui.css','swagger-ui-bundle.js','LICENSE','NOTICE']) {
  cpSync('node_modules/swagger-ui-dist/' + name, dir + name);
}
const paths = {};
const schemas = {};
for (const [resource, schema] of Object.entries({
  clients: inputs.clientPayloadSchema, projects: inputs.projectPayloadSchema,
  tasks: inputs.taskPayloadSchema, users: inputs.roleUpdateSchema,
})) schemas[resource] = z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input' });

const routes = /app\.(get|patch|post|delete)\('(\/api\/[^']+)', requireAuth,( requireAdmin,)?/g;
for (const [, method, route, admin] of readFileSync('server.ts','utf8').matchAll(routes)) {
  const path = route.replace(':id', '{id}');
  const resource = path.split('/')[2];
  const parameters = path.includes('{id}') ?
    [{name:'id', in:'path', required:true, schema:{ type:'integer', minimum:1 }}] : [];
  if (method === 'get' && ['clients','projects','tasks','audit-logs'].includes(resource) && !path.includes('options')) {
    for (const name of ['page', 'pageSize']) parameters.push({name, in:'query', schema:{type:'integer',minimum:1}});
  }
  const op = {
    tags:[resource], summary: method.toUpperCase() + ' ' + path,
    description: admin ? 'Administrator only.' : resource === 'tasks'
      ? 'Members can edit their own or assigned tasks. Only authors and administrators may delete.'
      : 'Requires a signed-in workspace account.',
    parameters, responses:{
      [method === 'post' ? '201' : '200']:{description:'Success'},
      400:{description:'Invalid input'}, 401:{description:'Missing or expired session'},
      403:{description:'Insufficient permissions'}, 404:{description:'Record not found'},
    },
  };
  if (['post','patch'].includes(method)) op.requestBody = {
    required:true, content:{'application/json':{schema:{$ref:'#/components/schemas/' + resource}}},
  };
  (paths[path] ??= {})[method] = op;
}
const enabled = process.argv.includes('--local');
writeFileSync(dir+'openapi.json',JSON.stringify({
  openapi:'3.0.3',info:{title:'Vektor CRM',version:'1.0.0',
    description: enabled ? 'Sign in to the local workspace first. Requests use the session in this tab.' :
    'Read-only reference. Run docker compose up --build in the repository to try authenticated requests.'},
  paths, security:[{bearer:[]}], components:{schemas,securitySchemes:{bearer:{type:'http',scheme:'bearer'}}},
},null,2));
writeFileSync(dir+'index.html',`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Vektor · API reference</title>
<link rel="stylesheet" href="swagger-ui.css"><main id="swagger"></main>
<script src="swagger-ui-bundle.js"></script><script>
SwaggerUIBundle({url:'./openapi.json',dom_id:'#swagger',validatorUrl:null,deepLinking:true,
${enabled ? "requestInterceptor: req => { if (new URL(req.url,location.href).origin===location.origin && sessionStorage.getItem('vektor-session')) req.headers.Authorization='Bearer '+sessionStorage.getItem('vektor-session'); return req; }" : "supportedSubmitMethods:[], plugins:[()=>({components:{authorizeBtn:()=>null}})]"}
});</script></html>`);
