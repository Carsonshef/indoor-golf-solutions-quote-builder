import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,"0")).join("");

Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response("ok",{headers:cors});
  try{
    const body=await request.json(),customerName=String(body.customerName||"").trim(),email=String(body.email||"").trim().toLowerCase(),submissionId=String(body.submissionId||"").trim();
    if(!customerName||customerName.length>160)return json({error:"Enter your name."},400);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:"Enter a valid email address."},400);
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId))return json({error:"Please refresh the form and try again."},400);
    if(!body.intake||typeof body.intake!=="object"||Array.isArray(body.intake)||!body.design||typeof body.design!=="object"||Array.isArray(body.design))return json({error:"The questionnaire payload is invalid."},400);
    for(const key of ["roomType","handedness","purpose","installation"]){if(typeof body.intake[key]!=="string"||!body.intake[key].trim())return json({error:"Please complete the required questions before submitting."},400);}
    if(Object.keys(body.intake).length>80||Object.keys(body.design).length>20)return json({error:"The questionnaire payload is too large."},400);
    const sourcePath=typeof body.design.roomSourcePath==="string"?body.design.roomSourcePath:"",conceptPath=typeof body.design.roomConceptPath==="string"?body.design.roomConceptPath:"";
    if(sourcePath||conceptPath){
      const api=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:request.headers.get("Authorization")||""}}});
      const {data:identity}=await api.auth.getUser();
      const prefix=identity.user?`intakes/${identity.user.id}/`:"";
      if(!prefix||!sourcePath.startsWith(prefix)||!conceptPath.startsWith(prefix))return json({error:"Room photos must belong to this browser session."},400);
    }
    const ip=request.headers.get("x-forwarded-for")?.split(",")[0].trim()||request.headers.get("cf-connecting-ip")||"unknown";
    const service=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const {data,error}=await service.rpc("submit_public_questionnaire",{p_submission_id:submissionId,p_rate_key:await hash(ip),p_customer_name:customerName,p_email:email,p_phone:String(body.phone||"").slice(0,80),p_location:String(body.location||"").slice(0,200),p_timeline:String(body.timeline||"").slice(0,80),p_notes:String(body.notes||"").slice(0,5000),p_intake:body.intake||{},p_design:body.design||{}});
    if(error){const message=error.message||"We could not save your questionnaire.";return json({error:message},message.includes("too many")?429:500);}
    return json(data);
  }catch(error){return json({error:error instanceof Error?error.message:"We could not save your questionnaire. Your draft is still saved on this device; please try again."},500);}
});
