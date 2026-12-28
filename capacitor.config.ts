import type {CapacitorConfig} from '@capacitor/cli'
const config:CapacitorConfig={
 appId:'app.dewibe.player',appName:'deWibe',webDir:'dist-ios',
 ios:{contentInset:'never',backgroundColor:'#F4F4F5',allowsLinkPreview:false},
 server:{hostname:'localhost',iosScheme:'capacitor'}
}
export default config
