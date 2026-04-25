fetch('https://ums.lpu.in/lpuums/').then(r=>r.text()).then(h=>{const m=h.match(/<option selected=.selected. value=.([^.]+)./i); console.log('ddlStartWith:', m ? m[1] : 'No match')})
