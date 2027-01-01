import {createServer,type Socket} from 'node:net';
/** Disposable loopback SMTP sink. No delivery outside the local test process. */
export async function registrationSmtpFixture(){
 const messages:{recipient:string;raw:string}[]=[];
 const sockets=new Set<Socket>();
 const rejectOnce=new Set<string>();
 const server=createServer(socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));
  socket.setEncoding('utf8');socket.write('220 synthetic-smtp ESMTP\r\n');
  let buffer='',data=false,recipient='',raw='';
  socket.on('data',chunk=>{
   buffer+=chunk;
   while(buffer.includes('\r\n')){
    const end=buffer.indexOf('\r\n'),line=buffer.slice(0,end);buffer=buffer.slice(end+2);
    if(data){
     if(line==='.'){if(rejectOnce.delete(recipient))socket.write('554 Email address is not verified\r\n');else{messages.push({recipient,raw});socket.write('250 2.0.0 accepted\r\n');}data=false;raw='';}
     else raw+=line+'\r\n';
    }else if(/^(EHLO|HELO)/i.test(line))socket.write('250-synthetic-smtp\r\n250 8BITMIME\r\n');
    else if(/^MAIL FROM:/i.test(line)){recipient='';socket.write('250 ok\r\n');}
    else if(/^RCPT TO:/i.test(line)){recipient=line.replace(/^RCPT TO:\s*<([^>]+)>.*$/i,'$1');socket.write('250 ok\r\n');}
    else if(/^DATA$/i.test(line)){data=true;raw='';socket.write('354 End with dot\r\n');}
    else if(/^QUIT$/i.test(line)){socket.end('221 bye\r\n');}
    else socket.write('250 ok\r\n');
   }
  });
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {url:`smtp://127.0.0.1:${(server.address() as {port:number}).port}`,messages, rejectNext(recipient:string){rejectOnce.add(recipient);},
  code(recipient:string){
   const last=messages.filter(m=>m.recipient===recipient).at(-1);
   // Nodemailer uses quoted-printable for UTF-8 text; the ASCII code itself is unchanged.
   return last?.raw.replace(/=\r\n/g,'').match(/Your verification code is:\s*(\d{6})/)?.[1]??'';
  },
  close:()=>new Promise<void>((resolve,reject)=>{for(const socket of sockets)socket.destroy();server.close(error=>error?reject(error):resolve());})
 };
}
