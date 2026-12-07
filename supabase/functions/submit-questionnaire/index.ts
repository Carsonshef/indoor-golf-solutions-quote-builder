import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});

Deno.serve(async request=>{
  if(request.method==="OPTIONS")return new Response("ok",{headers:cors});
  try{
    const body=await request.json();
    const customerName=String(body.customerName||"").trim(),email=String(body.email||"").trim().toLowerCase(),inviteToken=String(body.inviteToken||"").trim();
    if(!customerName||!email)return json({error:"Your name and email are required."},400);
    if(!inviteToken)return json({error:"Use the private questionnaire link sent by your Indoor Golf Solutions representative."},400);
    const service=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const {data,error}=await service.rpc("submit_questionnaire_invite",{p_token:inviteToken,p_customer_name:customerName,p_email:email,p_phone:String(body.phone||""),p_location:String(body.location||""),p_timeline:String(body.timeline||""),p_notes:String(body.notes||""),p_intake:body.intake||{},p_design:body.design||{}});
    if(error){
      const message=error.message||"We could not save your questionnaire.";
      const status=message.includes("email address")?400:message.includes("expired")||message.includes("already used")||message.includes("invalid")?410:500;
      return json({error:message},status);
    }
    return json(data);
  }catch(error){return json({error:error instanceof Error?error.message:"We could not save your questionnaire. Your draft is still saved on this device; please try again."},500);}
});
