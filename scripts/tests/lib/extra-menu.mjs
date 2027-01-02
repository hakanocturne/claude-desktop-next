// Synthetic File and Developer menu entries for the settings patch. Keep
// dollar signs in the local names, as in some minified Desktop releases.
export const extraMenuFixture = [
  'function nextMenuFixture(){',
  'const file={label:K$().formatMessage({defaultMessage:"File",id:"EfdnINFnIz"}),submenu:[',
  '{label:K$().formatMessage({defaultMessage:"Settings",id:"qHPWFPPXPZ"}),accelerator:"CmdOrCtrl+,",click:(e,t,n)=>{a9(),s2(),G?.webContents&&!G.webContents.isDestroyed()&&(RAl(G.webContents,n),ld.getDispatcher(G.webContents)?.dispatchNavigate(g7()?"/settings/claude-code":"/settings/desktop"))}},',
  '{type:"separator"}]};',
  'const dev={label:K$().formatMessage({defaultMessage:"Configure Third-Party Inference\\u2026",id:"9GRz7bC+rr"}),visible:d$()&&!(N$().type==="1p"&&v$("1p","other-provider")),click:()=>void g$("menu").catch(e=>U.info("[custom-3p] Setup window not opened",{errorType:H(e)}))};',
  'return {file,dev}}\n'
].join("");
