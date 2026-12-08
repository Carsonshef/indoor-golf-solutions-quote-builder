"use client";

import { createRoomConcept } from "./cloud-projects";

let installed=false;
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});

/** Bridges only the optional room-concept call for the static export. Project writes use the Edge Function directly. */
export function installStaticApiShim(){
  if(installed||typeof window==="undefined")return;
  installed=true;
  const nativeFetch=window.fetch.bind(window);
  window.fetch=async(input,init)=>{
    const url=typeof input==="string"?input:input instanceof Request?input.url:input.toString();
    if(!url.startsWith("/api/"))return nativeFetch(input,init);
    try{
      const body=init?.body?JSON.parse(String(init.body)):{};
      if(url==="/api/room-concept"&&init?.method==="POST"){const result=await createRoomConcept(body.image,body.comment||"");return json({image:result.conceptUrl,sourceUrl:result.sourceUrl,sourcePath:result.sourcePath,conceptPath:result.conceptPath});}
      return json({error:"This endpoint is not available."},404);
    }catch(error){return json({error:error instanceof Error?error.message:"Cloud request failed."},500);}
  };
}
