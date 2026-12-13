const base=import.meta.env.VITE_API_URL||"/api";
export async function api(path,method="GET",body){
  const res=await fetch(base+path,{method,headers:{"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(res.status===204)return null;
  const data=await res.json();
  if(!res.ok)throw new Error(data.error||"Request failed");
  return data;
}
