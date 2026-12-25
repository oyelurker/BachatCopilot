"use client";

import {Icon} from "../../app/ui";

export default function ToolsLauncher({items,openPanel,t}) {
  return <ul className="tools-launcher">
    {items.map(({id,icon,label,description})=><li key={id} data-tool={id}>
      <button type="button" aria-haspopup="dialog" onClick={()=>openPanel(id)}>
        <span className="tools-launcher-icon"><Icon name={icon} size={20}/></span>
        <span className="tools-launcher-copy"><strong>{t(...label)}</strong><small>{t(...description)}</small></span>
        <Icon name="arrow" size={15}/>
      </button>
    </li>)}
  </ul>;
}
