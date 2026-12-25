export function addDays(iso,days) {
  const date=new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}

function monthKey(month,offset) {
  const [year,number]=month.split("-").map(Number);
  return new Date(Date.UTC(year,number-1+offset,1)).toISOString().slice(0,7);
}

export function initialOverview(sample,today) {
  if(!sample) return {income:[],bills:[],history:[]};
  const month=today.slice(0,7);
  return {
    income:[
      {id:"sample-salary",name:"Monthly salary",amount_paise:3250000,date:`${month}-01`},
      {id:"sample-repayment",name:"Ananya",amount_paise:48000,date:today},
    ],
    bills:[
      {id:"sample-mobile",name:"Mobile plan",amount_paise:34900,date:addDays(today,1)},
      {id:"sample-power",name:"Electricity",amount_paise:112000,date:addDays(today,3)},
      {id:"sample-gym",name:"Gym membership",amount_paise:79900,date:addDays(today,5)},
    ],
    history:[[29500,17800],[28500,19950],[32000,18500],[30600,22400],[32500,21150]].map(([incoming,outgoing],i)=>({
      month:monthKey(month,i-5),incoming:incoming*100,outgoing:outgoing*100,
    })),
  };
}

export function cashFlow({entries,income,history,today,locale}) {
  const active=today.slice(0,7);
  const months=Array.from({length:6},(_,i)=>{
    const month=monthKey(active,i-5);
    const date=new Date(`${month}-01T12:00:00`);
    const seeded=history.find(row=>row.month===month);
    return {month,short:date.toLocaleDateString(locale,{month:"short"}),name:date.toLocaleDateString(locale,{month:"long",year:"numeric"}),
      incoming:seeded?.incoming??0,outgoing:seeded?.outgoing??0};
  });
  for(const [rows,field] of [[income,"incoming"],[entries,"outgoing"]]) {
    for(const row of rows) {
      if(row.date>today) continue;
      const month=months.find(item=>item.month===row.date.slice(0,7));
      if(month) month[field]+=row.amount_paise;
    }
  }
  return months;
}

export function moneyRiver({entries,income,history,today,period}) {
  const month=today.slice(0,7);
  const number=Number(month.slice(5));
  const offset=period==="year" ? number-1 : period==="quarter" ? (number-1)%3 : 0;
  const start=`${monthKey(month,-offset)}-01`;
  const incomeSources=new Map();
  const expenses=new Map();

  function add(rows,id,label,amount) {
    rows.set(id,{id,label,value:(rows.get(id)?.value||0)+amount});
  }
  for(const row of income) {
    if(row.date>=start&&row.date<=today) add(incomeSources,`income:${row.name.trim().toLowerCase()}`,row.name,row.amount_paise);
  }
  for(const row of entries) {
    if(row.date>=start&&row.date<=today) add(expenses,row.category,row.category,row.amount_paise);
  }
  for(const row of history) {
    if(`${row.month}-01`<start||row.month>month) continue;
    add(incomeSources,"sample-history","",row.incoming);
    add(expenses,"sample-history","",row.outgoing);
  }
  const sources=[...incomeSources.values()].filter(row=>row.value>0).sort((a,b)=>b.value-a.value);
  const destinations=[...expenses.values()].filter(row=>row.value>0).sort((a,b)=>b.value-a.value);
  const incoming=sources.reduce((sum,row)=>sum+row.value,0);
  const outgoing=destinations.reduce((sum,row)=>sum+row.value,0);
  return {start,sources,destinations,incoming,outgoing,net:incoming-outgoing};
}
