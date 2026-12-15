const fs=require("fs"); const crypto=require("crypto"); const {spawnSync}=require("child_process");
function loadEnv(file){const raw=fs.readFileSync(file,"utf8");const out={};for(const line of raw.split(/\r?\n/)){if(!line||line.trim().startsWith("#"))continue;const eq=line.indexOf("=");if(eq<0)continue;let v=line.slice(eq+1);if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))v=v.slice(1,-1);out[line.slice(0,eq).trim()]=v.trim();}return out;}
const env=loadEnv(".env");
const lib=env.BUNNY_LIBRARY_ID.trim();
const key=env.BUNNY_TOKEN_AUTH_KEY.trim();
const api=env.BUNNY_API_KEY.trim();
const vid="9978826c-1500-43f3-9292-fa1ec5813f5c";
const now=Math.floor(Date.now()/1000);
const exp=now+600;
const token=crypto.createHash("sha256").update(`${key}${vid}${exp}`).digest("hex");
const signed=`https://player.mediadelivery.net/embed/${lib}/${vid}?token=${token}&expires=${exp}`;
const unsigned=`https://player.mediadelivery.net/embed/${lib}/${vid}`;
function probe(url, referer){
  const args=["-sS","-o","NUL","-w","%{http_code}","-A","Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0"];
  if(referer) args.push("-e", referer);
  args.push(url);
  return spawnSync("curl.exe",args,{encoding:"utf8"}).stdout.trim();
}
// Also try signing with API key (wrong key control)
const tokApi=crypto.createHash("sha256").update(`${api}${vid}${exp}`).digest("hex");
const signedWithApi=`https://player.mediadelivery.net/embed/${lib}/${vid}?token=${tokApi}&expires=${exp}`;
console.log(JSON.stringify({
  token_key_chars: key.length,
  api_key_chars: api.length,
  expires: exp,
  expires_in_future: exp>now,
  probes: {
    unsigned_no_ref: probe(unsigned,null),
    unsigned_localhost: probe(unsigned,"http://localhost:3000/"),
    unsigned_seham: probe(unsigned,"https://sehamlatino.com/"),
    signed_token_no_ref: probe(signed,null),
    signed_token_localhost: probe(signed,"http://localhost:3000/lesson.html"),
    signed_token_seham: probe(signed,"https://sehamlatino.com/lesson.html"),
    signed_with_api_key_as_token_key_localhost: probe(signedWithApi,"http://localhost:3000/"),
  }
},null,2));
fs.writeFileSync("backups/_probe-signed-url.txt", signed);
