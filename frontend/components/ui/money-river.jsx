"use client";

// Ribbons and label separation adapted from Code and Chill's MIT-licensed Money River.
import {useState} from "react";
import {Icon,categories,hiCategories,money} from "../../app/ui";
import {moneyRiver} from "../../app/overview-data";

const periods=[["month","Month","महीना"],["quarter","Quarter","तिमाही"],["year","Year","साल"]];
const sourceColors=["#f4b333","#b6c755","#b8aea1","#cfa85d","#a48bc7","#b0c997"];
const categoryColors=["#49bea1","#77a8e2","#eab65c","#9c9ad9","#55c7ac","#fa9676","#a6abc1"];

function column(rows,height,scale) {
  const gap=10;
  const used=rows.reduce((sum,row)=>sum+row.value*scale,0)+gap*(rows.length-1);
  let y=(height-used)/2;
  let pooledY=0;
  return rows.map(row=>{
    const h=row.value*scale;
    const node={...row,y,h,pooledY,labelY:y+h/2};
    y+=h+gap;
    pooledY+=h;
    return node;
  });
}

function separateLabels(nodes,height) {
  const gap=34;
  let previous=-gap;
  for(const node of nodes) {
    node.labelY=Math.max(node.labelY,previous+gap);
    previous=node.labelY;
  }
  let next=height+gap;
  for(const node of nodes.slice().reverse()) {
    node.labelY=Math.min(node.labelY,next-gap);
    next=node.labelY;
  }
}

function ribbon(x1,y1,x2,y2,height) {
  const middle=(x1+x2)/2;
  return `M${x1} ${y1}C${middle} ${y1} ${middle} ${y2} ${x2} ${y2}v${height}C${middle} ${y2+height} ${middle} ${y1+height} ${x1} ${y1+height}Z`;
}

function RiverDiagram({sources,destinations,total,t}) {
  const [hover,setHover]=useState(null);
  const count=Math.max(sources.length,destinations.length);
  const height=Math.max(270,count*36+24);
  const scale=(height-(count-1)*10-20)/total;
  const middle=(height-total*scale)/2;
  const left=column(sources,height,scale);
  const right=column(destinations,height,scale);
  separateLabels(left,height);
  separateLabels(right,height);
  function node(row,input) {
    const x=input?185:741;
    const labelX=input?165:767;
    const labelEdge=input?labelX+4:labelX-4;
    const nodeEdge=input?x:x+10;
    const center=row.y+row.h/2;
    const dimmed=hover?.input===input&&hover.id!==row.id;
    return <g key={`${input?"source":"destination"}-${row.id}`} onPointerEnter={()=>setHover({id:row.id,input})} opacity={dimmed ? .35 : 1}>
      <title>{`${row.label} · ${money(row.value)}`}</title>
      <path d={input?ribbon(x+10,row.y,490,middle+row.pooledY,row.h):ribbon(500,middle+row.pooledY,x,row.y,row.h)} fill={row.color} opacity=".33"/>
      <rect x={x} y={row.y} width="10" height={row.h} rx="5" fill={row.color}/>
      {Math.abs(center-row.labelY)>4&&<path d={`M${nodeEdge} ${center}L${labelEdge} ${row.labelY}`} fill="none" stroke={row.color} strokeOpacity=".68" strokeWidth=".8"/>}
      <text x={labelX} y={row.labelY-3} textAnchor={input?"end":"start"} className="river-node-label">{row.label.length>24?`${row.label.slice(0,23)}…`:row.label}</text>
      <text x={labelX} y={row.labelY+13} textAnchor={input?"end":"start"} className="river-node-amount">{money(row.value)}</text>
    </g>;
  }
  return <svg className="river-diagram" viewBox={`0 -14 960 ${height+30}`} aria-hidden="true" onPointerLeave={()=>setHover(null)}>
    {left.map(row=>node(row,true))}
    {right.map(row=>node(row,false))}
    <rect x="490" y={middle} width="10" height={total*scale} rx="5" fill="#a0a5b1"/>
    <g transform={`translate(495 ${height/2})`}>
      <rect x="-79" y="-15" width="158" height="30" rx="10" className="river-pool"/>
      <text textAnchor="middle" y="4" className="river-pool-label">{t("Pooled funds","कुल राशि")}</text>
    </g>
  </svg>;
}

function RiverRows({label,rows}) {
  return <section className="river-rows">
    <h3>{label}</h3>
    <ul>{rows.map(row=><li key={row.id}><i style={{background:row.color}} aria-hidden="true"/><span>{row.label}</span><strong>{money(row.value)}</strong></li>)}</ul>
  </section>;
}

export default function MoneyRiver({entries,income,history,today,t,locale,close,titleRef,onLogIncome,onLogExpense}) {
  const [period,setPeriod]=useState("month");
  const flow=moneyRiver({entries,income,history,today,period});
  const total=Math.max(flow.incoming,flow.outgoing);
  const labels=new Intl.DateTimeFormat(locale,{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
  const range=labels.formatRange(new Date(`${flow.start}T12:00:00Z`),new Date(`${today}T12:00:00Z`));
  const sources=flow.sources.map((row,i)=>({...row,label:row.label||t("Earlier sample income","पहले की नमूना आय"),color:sourceColors[i%sourceColors.length]}));
  const destinations=flow.destinations.map(row=>{
    const i=categories.indexOf(row.label);
    return {...row,label:row.label?t(row.label,hiCategories[i]||row.label):t("Earlier sample spending","पहले का नमूना खर्च"),color:categoryColors[i]||"#92969c"};
  });
  const visibleSources=sources.slice(0,5);
  if(sources.length>5) visibleSources.push({id:"other-sources",label:t("Other income","अन्य आय"),value:sources.slice(5).reduce((sum,row)=>sum+row.value,0),color:"#b0c997"});
  if(flow.incoming>0&&flow.net<0) {
    const shortfall={id:"shortfall",label:t("Shortfall","कमी"),value:-flow.net,color:"#ec9379"};
    visibleSources.push(shortfall);
  }
  if(flow.net>0) destinations.push({id:"kept",label:t("Kept","शेष"),value:flow.net,color:"#77a8e2"});

  return <section className="card money-river" aria-labelledby="money-river-title">
    <header className="river-header">
      <div><h2 id="money-river-title" tabIndex={-1} ref={titleRef}>{t("Money river","पैसे का प्रवाह")}</h2><p>{t("Where it came from and where it went","पैसा कहाँ से आया और कहाँ गया")}</p></div>
      <div className="river-controls">
        <div className="river-periods" role="group" aria-label={t("Cash-flow period","आय और खर्च की अवधि")}>
          {periods.map(([id,en,hi])=><button key={id} aria-pressed={id===period} onClick={()=>setPeriod(id)}>{t(en,hi)}</button>)}
        </div>
        {close&&<button className="square river-close" onClick={close} aria-label={t("Close money flow","पैसे का प्रवाह बंद करें")}><Icon name="close" size={16}/></button>}
      </div>
    </header>
    <dl className="river-totals" aria-live="polite" aria-label={range}>
      <div><dt>{t("In","आय")}</dt><dd>{money(flow.incoming)}</dd></div>
      <div><dt>{t("Out","खर्च")}</dt><dd>{money(flow.outgoing)}</dd></div>
      <div><dt>{flow.net<0?t("Shortfall","कमी"):t("Kept","शेष")}</dt><dd>{money(Math.abs(flow.net))}</dd></div>
    </dl>
    <p className="river-range">{range}</p>
    {flow.incoming>0?<div className="river-display">
      <RiverDiagram key={period} sources={visibleSources} destinations={destinations} total={total} t={t}/>
      <div className="river-breakdown">
        <RiverRows label={t("Income sources","आय के स्रोत")} rows={sources}/>
        <RiverRows label={t("Where it went","पैसा कहाँ गया")} rows={destinations}/>
      </div>
    </div>:flow.outgoing>0?<div className="river-spending-only">
      <p>{t("No income logged for this period.","इस अवधि के लिए कोई आय दर्ज नहीं है।")}</p>
      <RiverRows label={t("Spending by category","श्रेणी के हिसाब से खर्च")} rows={destinations}/>
    </div>:<div className="river-empty">
      <p>{t("No income or expenses logged for this period.","इस अवधि के लिए कोई आय या खर्च दर्ज नहीं है।")}</p>
      <div className="river-empty-actions">
        <button type="button" aria-haspopup="dialog" className="primary" onClick={()=>onLogIncome()}><Icon name="plus" size={16}/>{t("Log income","आय जोड़ें")}</button>
        <button type="button" aria-haspopup="dialog" onClick={onLogExpense}><Icon name="plus" size={16}/>{t("Log expense","खर्च जोड़ें")}</button>
      </div>
    </div>}
  </section>;
}
