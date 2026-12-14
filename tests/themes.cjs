const browserTest=require('./browser.cjs');
browserTest(async page=>{
  await page.addStyleTag({content:'*,*::before,*::after{transition:none!important;animation:none!important}'});
  for(const width of [375,1280]){
    await page.setViewportSize({width,height:800});
    for(const theme of ['default','white','winter']){
      const result=await page.evaluate(theme=>{
        state.settings.theme=theme;
        applySeason();
        const result=[];
        function snapshot(){
          result.push([...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length).map(e=>{
            const c=getComputedStyle(e);
            return [e.tagName,e.id,c.color,c.backgroundColor,c.borderTopColor,c.width,c.height];
          }));
        }
        switchTab('workout');enterSession();snapshot();
        openProfileDrawer('settings');snapshot();closeProfileDrawer();leaveSession();
        switchTab('program');snapshot();
        return result;
      },theme);
      console.log(JSON.stringify({theme,width,result}));
    }
  }
});
