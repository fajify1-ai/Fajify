import 'reflect-metadata';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validateBootstrapSmtp,type BootstrapSmtp} from '../src/admin/head-bootstrap.controller';
const config:BootstrapSmtp={region:'eu-west-1',port:587,sender:'auth@fixture.test',username:'SYNTHETICUSERNAME123',password:'SyntheticPassword123+/='};
test('Head bootstrap SMTP restricts fixed SES endpoint region, TLS port and approved sender domain',()=>{
 process.env.FAJI_SES_SENDER_DOMAIN='fixture.test';
 assert.deepEqual(validateBootstrapSmtp(config),config);
 for(const invalid of [{...config,region:'127.0.0.1'},{...config,region:'eu-west-1.evil.test'},{...config,port:25},{...config,sender:'auth@outside.test'},{...config,sender:'auth@fixture.test\r\nBcc:evil@outside.test'},{...config,password:'x'}])assert.throws(()=>validateBootstrapSmtp(invalid as BootstrapSmtp),{status:400});
 delete process.env.FAJI_SES_SENDER_DOMAIN;assert.throws(()=>validateBootstrapSmtp(config),{status:503});
});
