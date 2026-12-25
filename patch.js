const fs=require('fs');
fs.copyFileSync('native/MainActivity.java','android/app/src/main/java/com/pagenest/reader/MainActivity.java');
const file='android/app/src/main/AndroidManifest.xml';
let xml=fs.readFileSync(file,'utf8');
if(!xml.includes('android.intent.action.VIEW')){
  const types=['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/*'].map(t=>`<data android:mimeType="${t}" />`).join('');
  const filters=['VIEW','SEND'].map(a=>`<intent-filter><action android:name="android.intent.action.${a}" /><category android:name="android.intent.category.DEFAULT" />${types}</intent-filter>`).join('');
  xml=xml.replace('</activity>',filters+'</activity>');
  fs.writeFileSync(file,xml);
}
