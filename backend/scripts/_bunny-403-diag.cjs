const fs=require("fs"); const crypto=require("crypto"); const {spawnSync}=require("child_process");
function loadEnv(file){const raw=fs.readFileSync(file,"utf8");const out={};for(const line of raw.split(/\r?\n/)){if(!line||line.trim().startsWith("#"))continue;const eq=line.indexOf("=");if(eq<0)continue;let v=line.slice(eq+1);if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))v=v.slice(1,-1);out[line.slice(0,eq).trim()]=v.trim();}return out;}
const env=loadEnv(".env");
const lib=(env.BUNNY_LIBRARY_ID||"").trim();
const api=(env.BUNNY_API_KEY||"").trim();
const tok=(env.BUNNY_TOKEN_AUTH_KEY||"").trim();
const now=Math.floor(Date.now()/1000);
const offset=new Date().getTimezoneOffset();
console.log(JSON.stringify({
  reloaded:true,
  env_mtime: fs.statSync(".env").mtime.toISOString(),
  library_id: lib, // library id is not a secret
  library_id_chars: lib.length,
  api_key_chars: api.length,
  token_key_chars: tok.length,
  token_ne_api: tok!==api,
  token_looks_uuid_segments: (tok.match(/-/g)||[]).length,
  server_unix_now: now,
  server_iso_utc: new Date().toISOString(),
  tz_offset_min: offset,
  clock_sane: now>1700000000 && now<2000000000,
},null,2));
// Live library + first video
const r=spawnSync("curl.exe",["-sS","-w","\n__HTTP__:%{http_code}","-H",`AccessKey: ${api}`,"-H","Accept: application/json",`https://video.bunnycdn.com/library/${lib}`],{encoding:"utf8"});
const parts=r.stdout.split("\n__HTTP__:");
let libJson=null; try{libJson=JSON.parse(parts[0]);}catch{}
const st=Number(parts[1]);
console.log(JSON.stringify({
  library_http: st,
  library_id_from_api: libJson && (libJson.Id??libJson.id),
  library_name_chars: libJson ? String(libJson.Name||libJson.name||"").length : 0,
  // Security-related fields if present (booleans only)
  has_AccessKey: libJson ? ("AccessKey" in libJson) : false,
  fields_sample: libJson ? Object.keys(libJson).slice(0,40) : [],
},null,2));
