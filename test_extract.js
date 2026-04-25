const html = '<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="hello/world+123" />';
const name = '__VIEWSTATE';
let regex = new RegExp(`name="${name}"(?:[^>]*?)value="([^"]*)"`);
let m = html.match(regex);
console.log(m ? m[1] : 'fail');
