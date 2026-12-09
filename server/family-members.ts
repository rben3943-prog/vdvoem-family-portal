export const familyMembers=[
 {id:'yuvomi-1',name:'Артур',emailHash:'4368f3bdd91e407abfe539fa96a303109056e17a5599f7616fc8af85ce4cf1ff',color:'#78945b'},
 {id:'partner-1',name:'Кристина',emailHash:'fa6d32e4b14de46f663bb5d246d1bade5f5f4c187e5f4755f5db1ba51e21d461',color:'#b17c91'},
] as const;
export type FamilyMember=typeof familyMembers[number];
