const {execFileSync}=require('node:child_process');
for(const command of ['db:generate','build']){
 execFileSync(process.execPath,[process.env.npm_execpath,'run',command],{stdio:'inherit',env:{...process.env,NODE_ENV:'production',DATABASE_URL:'mysql://offline@127.0.0.1:1/build',NEXT_PUBLIC_API_URL:'/api',NEXT_TELEMETRY_DISABLED:'1'}});
}
