// Bound to the confirmed Site owner's verified email, never to the first visitor.
// Sites authenticates this field; its stable visitor ID is recorded after authorization.
export const ownerEmailDigest='4368f3bdd91e407abfe539fa96a303109056e17a5599f7616fc8af85ce4cf1ff';
export async function matchesOwnerEmail(email:string,expected=ownerEmailDigest){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email.trim().toLowerCase()));
 const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 return digest===expected;
}
