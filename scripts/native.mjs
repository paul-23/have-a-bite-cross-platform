import { buildLauncherIcons } from './app-icons.mjs';
import { buildOrigin, previousOrigins, siteOrigin } from '../src/origins.js';
import { linkPaths } from './link-paths.mjs';
import { nativeUpdateConfig } from './mobile-update.mjs';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import sharp from 'sharp';
const root=new URL('../',import.meta.url);
const at=(name)=>new URL(name,root);
const platform=process.argv[2];
const exists=async p=>{try{await access(p);return true;}catch{return false;}};
const put=async(name,data)=>{const file=at(name);await mkdir(new URL('./',file),{recursive:true});await writeFile(file,data);};
const liveUpdate = nativeUpdateConfig();
const generatedConfig = { android: 'android/app/src/main/assets/capacitor.config.json', ios: 'ios/App/App/capacitor.config.json' }[platform];
if (liveUpdate && generatedConfig) {
 const nativeConfig = JSON.parse(await readFile(at(generatedConfig), 'utf8'));
 nativeConfig.plugins ??= {};
 nativeConfig.plugins.LiveUpdate = liveUpdate;
 await put(generatedConfig, JSON.stringify(nativeConfig, null, 2) + '\n');
}
// Diseño propio de los anuncios pequeños. Si cambia la versión del complemento, hay que rehacer la copia de config/admob.
const admob = 'node_modules/@capacitor-community/admob/', admobVersion = JSON.parse(await readFile(at(admob + 'package.json'), 'utf8')).version;
if (admobVersion !== '8.5.1') throw Error('config/admob es para AdMob 8.5.1 y está instalada la ' + admobVersion + '.');
await put(admob + (platform === 'ios' ? 'ios/Sources/AdMobPlugin/NativeAds/PluginNativeAdView.swift' : 'android/src/main/java/com/getcapacitor/community/admob/nativeads/PluginNativeAdView.kt'),
  await readFile(at('config/admob/PluginNativeAdView.' + (platform === 'ios' ? 'swift' : 'kt'))));
const origin = buildOrigin(process.env.HAB_PUBLIC_ORIGIN);
const hosts = [origin.origin, ...(origin.origin === siteOrigin ? previousOrigins : [])].map(url => new URL(url).hostname);
if (hosts.some(host => !/^[a-z0-9.-]+$/.test(host))) throw Error('Dominio de invitación no válido.');
const appId=JSON.parse(await readFile(at('capacitor.config.json'),'utf8')).appId;
const iosIcon='ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png';
const bg='#101016';
const logo=await readFile(at('src/brand.svg'));
const icon=await sharp({create:{width:1024,height:1024,channels:3,background:bg}})
 .composite([{input:await sharp(logo).resize(820,820).png().toBuffer(),gravity:'centre'}])
 .flatten({background:bg}).png().toBuffer();
const splash=await sharp({create:{width:2732,height:2732,channels:3,background:bg}}).png().toBuffer();
const launchMark=logo;
await buildLauncherIcons(platform, put);
if(platform==='android'){
 const dir='android/app/src/main/';
 const manifest=dir+'AndroidManifest.xml';
 let xml=await readFile(at(manifest),'utf8');
 const filter=hosts.map(host => `<intent-filter android:autoVerify="true">\n                <action android:name="android.intent.action.VIEW" />\n                <category android:name="android.intent.category.DEFAULT" />\n                <category android:name="android.intent.category.BROWSABLE" />\n                ${linkPaths.map(route=>`<data android:scheme="https" android:host="${host}" android:path="${route}" />`).join("\n                ")}\n            </intent-filter>`).join("\n            ");
 xml=xml.replace(/<intent-filter android:autoVerify="true">[\s\S]*?<\/intent-filter>\s*/g,m=>(m.includes('android:path="/invite.html"')||m.includes('android:pathPrefix="/invite"'))?'':m);
 if(!xml.includes('</activity>'))throw Error('No se encuentra MainActivity');
 xml=xml.replace(/\s*<\/activity>/, '\n            ' + `${filter}\n        </activity>`);await put(manifest,xml);
 const res=dir+'res/';
 for(const [density,size] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192})){
  const png=await sharp(icon).resize(size,size,{fit:'cover'}).png().toBuffer();
  for(const name of ['ic_launcher','ic_launcher_round'])await put(`${res}mipmap-${density}/${name}.png`,png);
  const n=Math.round(size*2.25),inner=Math.round(n*.62);
  const adaptive=await sharp({create:{width:n,height:n,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:await sharp(icon).resize(inner,inner).png().toBuffer(),gravity:'centre'}]).png().toBuffer();
  await put(`${res}mipmap-${density}/ic_launcher_foreground.png`,adaptive);
 }
 await put(res+'values/hab_brand.xml',`<?xml version="1.0" encoding="utf-8"?><resources><color name="hab_launch_background">${bg}</color></resources>`);
 for(const name of ['ic_launcher','ic_launcher_round'])await put(`${res}mipmap-anydpi-v26/${name}.xml`,'<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/hab_launch_background"/><foreground android:drawable="@mipmap/ic_launcher_foreground"/></adaptive-icon>');
 await put(res+'drawable-nodpi/hab_splash.png',await sharp(splash).resize(1080,1080,{fit:'contain',background:bg}).png().toBuffer());
 await put(res+'drawable-nodpi/hab_launch_icon.png',await sharp({create:{width:432,height:432,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:await sharp(launchMark).resize(190,190).png().toBuffer(),gravity:'centre'}]).png().toBuffer());
 const styles=res+'values/styles.xml';let style=await readFile(at(styles),'utf8');
 const re=/(<style\s+name="AppTheme.NoActionBarLaunch"[^>]*>)([\s\S]*?)(<\/style>)/;
 if(!re.test(style))throw Error('No se encuentra AppTheme.NoActionBarLaunch');
 style=style.replace(re,(_,a,b,c)=>{b=b.replace(/<item name="(?:android:background|windowSplashScreenBackground|windowSplashScreenAnimatedIcon|postSplashScreenTheme)">[\s\S]*?<\/item>/g,'');return a+b+'\n        <item name="android:background">@drawable/hab_splash</item>\n        <item name="windowSplashScreenBackground">@color/hab_launch_background</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/hab_launch_icon</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>\n    '+c;});await put(styles,style);
 const applyStatusTheme=(source)=>source.replace(/(<style\s+name="AppTheme(?:\.NoActionBar|\.NoActionBarLaunch)?"[^>]*>)([\s\S]*?)(<\/style>)/g,(_,a,b,c)=>{
  b=b.replace(/<item name="android:(?:statusBarColor|windowLightStatusBar|windowBackground)">[\s\S]*?<\/item>/g,'');
  return a+b+'\n        <item name="android:statusBarColor">@color/hab_launch_background</item>\n        <item name="android:windowLightStatusBar">false</item>\n        <item name="android:windowBackground">@color/hab_launch_background</item>\n    '+c;
 });
 await put(styles,applyStatusTheme(style));
 for(const qualifier of ['values-night','values-v23','values-v27','values-v31','values-night-v31']){
  const file=res+qualifier+'/styles.xml';if(await exists(at(file)))await put(file,applyStatusTheme(await readFile(at(file),'utf8')));
 }
 console.log('Android: App Link y recursos actualizados.');
}else if(platform==='ios'){
 const assets='ios/App/App/Assets.xcassets/';
 await put(iosIcon,await sharp(icon).removeAlpha().png().toBuffer());
 if(!await exists(at(assets+'AppIcon.appiconset/Contents.json'))){await put(assets+'AppIcon.appiconset/Contents.json',JSON.stringify({images:[{filename:'AppIcon-512@2x.png',idiom:'universal',platform:'ios',size:'1024x1024'}],info:{author:'xcode',version:1}},null,2));}
 {for(const name of ['splash-2732x2732-2.png','splash-2732x2732-1.png','splash-2732x2732.png'])await put(assets+'Splash.imageset/'+name,splash);await put(assets+'Splash.imageset/Contents.json',JSON.stringify({images:['splash-2732x2732-2.png','splash-2732x2732-1.png','splash-2732x2732.png'].map((filename,i)=>({filename,idiom:'universal',scale:`${i+1}x`})),info:{author:'xcode',version:1}},null,2));}
 const project='ios/App/App.xcodeproj/project.pbxproj';let pbx=await readFile(at(project),'utf8');
 const current=[...new Set([...pbx.matchAll(/CODE_SIGN_ENTITLEMENTS\s*=\s*"?([^;"\n]+)"?;/g)].map(m=>m[1].trim()))];
 if(current.length>1)throw Error('Hay varios archivos de entitlements: añade Associated Domains manualmente en Xcode.');
 const relative=current[0]||'App/App.entitlements';if(!/^[A-Za-z0-9_./-]+$/.test(relative)||relative.includes('..'))throw Error('Ruta de entitlements personalizada: configura Xcode manualmente.');
 const ent='ios/App/'+relative;
 let content=await exists(at(ent))?await readFile(at(ent),'utf8'):'<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict></dict></plist>';
 const entry = hosts.map(host => `<string>applinks:${host}</string>`).filter(item => !content.includes(item)).join('');
 if(entry){
  if(/<key>com.apple.developer.associated-domains<\/key>\s*<array>/.test(content))content=content.replace(/(<key>com.apple.developer.associated-domains<\/key>\s*<array>)/,`$1${entry}`);
  else if(content.includes('com.apple.developer.associated-domains'))throw Error('Entitlements no reconocidos; configura Associated Domains en Xcode.');
  else content=content.replace('</dict></plist>','</dict>\n</plist>').replace(/<\/dict>\s*<\/plist>/,`<key>com.apple.developer.associated-domains</key><array>${entry}</array></dict>\n</plist>`);
 }
 const aps=/<key>aps-environment<\/key>\s*<string>\$\(HAB_APS_ENVIRONMENT\)<\/string>/;
 if(process.env.HAB_IOS_PUSH==='1'&&!content.includes('<key>aps-environment</key>')){
  content=content.replace(/<\/dict>\s*<\/plist>/,'<key>aps-environment</key><string>$(HAB_APS_ENVIRONMENT)</string></dict></plist>');
 }else if(process.env.HAB_IOS_PUSH==='0')content=content.replace(aps,'');
 await put(ent,content);
 if(!current.length){let count=0;pbx=pbx.replace(/(\s*)(PRODUCT_BUNDLE_IDENTIFIER\s*=\s*[^;]+;)/g,(m,space,line)=>{if(!line.includes(appId))return m;count++;return `${space}CODE_SIGN_ENTITLEMENTS = ${relative};${space}${line}`;});if(!count)throw Error('Bundle ID personalizado: asigna el archivo de entitlements en Xcode.');await put(project,pbx);}
 const storyboard='ios/App/App/Base.lproj/LaunchScreen.storyboard';
 if(await exists(at(storyboard))){let xml=await readFile(at(storyboard),'utf8');xml=xml.replace(/<color key="backgroundColor"[^>]*\/>/g,'<color key="backgroundColor" red="0.062745098" green="0.062745098" blue="0.086274510" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>');await put(storyboard,xml);}
 console.log('iOS: Associated Domains configurado; icono y fondo de arranque actualizados.');
}else throw Error('Usa android o ios.');
