// Only interact with the IPA area and its newly opened file picker.
using System.Windows.Automation;
using System;
using System.IO;
using System.Drawing;
using System.Text;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Collections.Generic;

class Transfer {
    delegate bool Visit(IntPtr hwnd,IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit cb,IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h,Visit cb,IntPtr data);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flag);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out Rectangle r);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h,int cmd);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr h,int id);
    [DllImport("user32.dll")] static extern bool IsChild(IntPtr parent,IntPtr child);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,StringBuilder s,int n);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool PostMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h,int msg,IntPtr w,IntPtr l,int flags,int ms,out IntPtr result);
    static string Kind(IntPtr h) {
        var s=new StringBuilder(128);
        GetClassName(h,s,s.Capacity);
        return s.ToString();
    }
    static string Title(IntPtr h) {
        var s=new StringBuilder(256);
        GetWindowText(h,s,s.Capacity);
        return s.ToString().ToLowerInvariant();
    }
    static int Pid(IntPtr h) {
        int p;
        GetWindowThreadProcessId(h,out p);
        return p;
    }
    static List<IntPtr> Windows(IntPtr parent) {
        var list=new List<IntPtr>();
        Visit cb=delegate(IntPtr h,IntPtr unused) {if(IsWindowVisible(h))list.Add(h);return true;};
        if(parent==IntPtr.Zero)EnumWindows(cb,IntPtr.Zero);
        else EnumChildWindows(parent,cb,IntPtr.Zero);
        return list;
    }
    static string ButtonText(IntPtr button) {
        IntPtr buf=Marshal.AllocHGlobal(256),result;
        try {
            if(SendMessageTimeout(button,13,(IntPtr)128,buf,2,500,out result)==IntPtr.Zero)return "";
            return Marshal.PtrToStringUni(buf,result.ToInt32()).ToLowerInvariant();
        } finally {Marshal.FreeHGlobal(buf);}
    }
    static bool SetPath(IntPtr edit,string path) {
        IntPtr buf=Marshal.StringToHGlobalUni(path), result;
        try {
            if(SendMessageTimeout(edit,12,IntPtr.Zero,buf,2,1000,out result)==IntPtr.Zero || result==IntPtr.Zero)return false;
            Thread.Sleep(150);
            Marshal.WriteInt16(buf,0);
            return SendMessageTimeout(edit,13,(IntPtr)(path.Length+1),buf,2,1000,out result)!=IntPtr.Zero
                && result.ToInt32()==path.Length && Marshal.PtrToStringUni(buf)==path;
        } finally {Marshal.FreeHGlobal(buf);}
    }
    static int Choose(IntPtr main,int pid,string path) {
        if(IsIconic(main))ShowWindowAsync(main,9);
        SetForegroundWindow(main);
        Thread.Sleep(450);
        Rectangle r;
        if(!IsWindowEnabled(main) || Pid(main)!=pid || !GetClientRect(main,out r)
           || r.Width<340 || r.Height<145 || r.Width<r.Height) return 4;
        var old=Windows(IntPtr.Zero);
        // Sideloadly 0.80 has a clickable IPA tile at the upper left.
        int x=Math.Min(r.Width/11,r.Height/4);
        int y=Math.Min(r.Height/3,r.Width/8);
        IntPtr point=(IntPtr)(x+(y<<16));
        if(!PostMessage(main,0x200,IntPtr.Zero,point) ||
           !PostMessage(main,0x201,(IntPtr)1,point) ||
           !PostMessage(main,0x202,IntPtr.Zero,point))return Marshal.GetLastWin32Error()==5?8:4;
        int code=5;
        for(int i=0;i<60;i++) {
            Thread.Sleep(100);
            foreach(IntPtr h in Windows(IntPtr.Zero)) {
                if(old.Contains(h) || Pid(h)!=pid || GetAncestor(h,3)!=main || Kind(h)!="#32770") continue;
                code=6;
                IntPtr ok=GetDlgItem(h,1);
                if(ok==IntPtr.Zero || Kind(ok)!="Button" || !IsWindowVisible(ok))continue;
                string caption=ButtonText(ok).Replace("&","");
                if(!caption.StartsWith("open") && !caption.StartsWith("открыть"))continue;
                IntPtr edit=IntPtr.Zero;
                foreach(IntPtr item in Windows(h)) {
                    if(GetDlgCtrlID(item)==1148) {
                        if(Kind(item)=="Edit") edit=item;
                        foreach(IntPtr child in Windows(item))if(Kind(child)=="Edit")edit=child;
                    }
                }
                if(edit==IntPtr.Zero) {
                    var legacy=GetDlgItem(h,1152);
                    if(Kind(legacy)=="Edit" && IsWindowVisible(legacy))edit=legacy;
                }
                if(edit==IntPtr.Zero || !IsWindowEnabled(edit))continue;
                if(!IsChild(h,edit) || Pid(edit)!=pid || !SetPath(edit,path))return 7;
                if(Pid(h)!=pid || GetAncestor(h,3)!=main || !IsChild(h,ok) ||
                   !IsWindowEnabled(ok) || !PostMessage(ok,0xf5,IntPtr.Zero,IntPtr.Zero))return 7;
                for(int n=0;n<35;n++){
                    Thread.Sleep(100);
                    if(!IsWindowVisible(h))return 0;
                }
                return 7;
            }
        }
        return code;
    }
    // No coordinate or keyboard fallback for Start. Only invoke the button
    // after the exact visible IPA name and selected device have been matched.
    // Accept the exact basename or the full path of the staged copy only.
    static string Clean(string value) {
        return System.Text.RegularExpressions.Regex.Replace(value ?? "",
            @"[\r\n\u00ad\u200b\u200e\u200f\ufeff]","").Trim();
    }
    static bool Exact(string value,string path) {
        string clean=Clean(value);
        return String.Equals(clean,Path.GetFileName(path),StringComparison.OrdinalIgnoreCase)
            || String.Equals(clean,path,StringComparison.OrdinalIgnoreCase);
    }
    static bool InTile(System.Windows.Rect box,System.Windows.Rect main) {
        return !box.IsEmpty && box.Width>0 && box.Height>0 &&
            box.Left>=main.Left && box.Left+box.Width/2<main.Left+main.Width*.19 &&
            box.Top>=main.Top && box.Top<main.Bottom;
    }
    static string Caption(AutomationElement item) {
        string text=Clean(item.Current.Name);
        if(text.Length>0)return text;
        object p;
        if(item.TryGetCurrentPattern(ValuePattern.Pattern,out p))
            return Clean(((ValuePattern)p).Current.Value);
        if(item.TryGetCurrentPattern(TextPattern.Pattern,out p))
            return Clean(((TextPattern)p).DocumentRange.GetText(260));
        return "";
    }
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rectangle r);
    // Qt can expose the tile as Custom, Image, Button, or multiple text runs.
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromPoint(Point pt,
        [MarshalAs(UnmanagedType.Interface)] out Accessibility.IAccessible obj,
        [MarshalAs(UnmanagedType.Struct)] out object child);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point pt);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Point pt);
    static bool LegacyLabel(IntPtr h,int pid,string path) {
        Rectangle r;
        if(!GetClientRect(h,out r))return false;
        foreach(int percent in new int[]{63,67,71}) {
            Point pt=new Point(r.Width/11,r.Height*percent/100);
            if(!ClientToScreen(h,ref pt))continue;
            IntPtr hit=WindowFromPoint(pt);
            if(GetAncestor(hit,2)!=h || Pid(hit)!=pid)continue;
            try {
                Accessibility.IAccessible obj;
                object child;
                if(AccessibleObjectFromPoint(pt,out obj,out child)!=0 || obj==null)continue;
                if(Exact(obj.get_accName(child),path))return true;
                if(Exact(obj.get_accValue(child),path))return true;
            }catch(COMException){}catch(ArgumentException){}catch(NotImplementedException){}
        }
        return false;
    }
    static bool FileShown(IntPtr h,int pid,string path,out int reason) {
        reason=15;
        var root=AutomationElement.FromHandle(h);
        var bounds=root.Current.BoundingRectangle;
        var pieces=new SortedDictionary<double,string>();
        foreach(AutomationElement item in root.FindAll(TreeScope.Descendants,Condition.TrueCondition)){
            try {
                var info=item.Current;
                if(info.ProcessId!=pid || info.IsOffscreen || info.IsPassword ||
                   !InTile(info.BoundingRectangle,bounds) || info.ControlType==ControlType.Edit)continue;
                string text=Caption(item);
                if(Exact(text,path))return true;
                if(text.Length>0)reason=11;
                if(text.Length>0 && info.ControlType==ControlType.Text)
                    pieces[info.BoundingRectangle.Top]=text;
            }catch(ElementNotAvailableException){}catch(InvalidOperationException){}
        }
        if(pieces.Count>=2 && pieces.Count<=3 && Exact(String.Concat(pieces.Values),path))return true;
        // Some Win32 labels have a caption but no accessible Name.
        foreach(IntPtr child in Windows(h)) {
            if(Pid(child)!=pid || !Kind(child).Equals("Static",StringComparison.OrdinalIgnoreCase))continue;
            Rectangle r;
            if(!GetWindowRect(child,out r) || r.Width<=r.X || r.Height<=r.Y)continue;
            if(!InTile(new System.Windows.Rect(r.X,r.Y,r.Width-r.X,r.Height-r.Y),bounds))continue;
            if(Exact(ButtonText(child),path))return true;
        }
        return LegacyLabel(h,pid,path);
    }
    static bool Selected(AutomationElement box,string expected) {
        object pat;
        string value="";
        if(box.TryGetCurrentPattern(SelectionPattern.Pattern,out pat)) {
            var items=((SelectionPattern)pat).Current.GetSelection();
            if(items.Length==1)value=items[0].Current.Name;
        }
        if(String.IsNullOrEmpty(value) && box.TryGetCurrentPattern(ValuePattern.Pattern,out pat))
            value=((ValuePattern)pat).Current.Value;
        if(String.IsNullOrEmpty(value))value=box.Current.Name;
        return System.Text.RegularExpressions.Regex.IsMatch(value.Replace("-","").ToLowerInvariant(),
            "(?<![a-z0-9])"+expected+"(?![a-z0-9])");
    }
    static int Guard(IntPtr h,int pid,string path,string serial, bool click) {
        string id=serial.Replace("-","").ToLowerInvariant();
        if(!System.Text.RegularExpressions.Regex.IsMatch(id,"^([0-9a-f]{24}|[0-9a-f]{40})$"))return 12;
        int why;
        int reason=11;
        for(int i=0;i<18;i++) {
            Thread.Sleep(350);
            if(Pid(h)!=pid || !IsWindowEnabled(h) || !IsWindowVisible(h))continue;
            if(!FileShown(h,pid,path,out why)){reason=why;continue;}
            var root=AutomationElement.FromHandle(h);
            var all=root.FindAll(TreeScope.Descendants,new OrCondition(
                new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button),
                new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.ComboBox)));
            AutomationElement start=null, device=null;
            foreach(AutomationElement item in all) {
                if(item.Current.IsOffscreen || item.Current.ProcessId!=pid)continue;
                var type=item.Current.ControlType;
                if(type==ControlType.ComboBox) {
                    if(device==null || item.Current.BoundingRectangle.Top<device.Current.BoundingRectangle.Top)device=item;
                }
                else if(type==ControlType.Button && item.Current.Name.Replace("&","").Trim()=="Start") {
                    if(start!=null)return 13;
                    start=item;
                }
            }
            if(device==null || !Selected(device,id)){reason=12;continue;}
            object action;
            if(start==null || !start.Current.IsEnabled || !start.TryGetCurrentPattern(InvokePattern.Pattern,out action)){
                reason=13;continue;
            }
            if(!click)return 0;
            if(!Selected(device,id) || !FileShown(h,pid,path,out why) || !IsWindowEnabled(h) ||
               Pid(h)!=pid || !start.Current.IsEnabled || start.Current.Name.Replace("&","").Trim()!="Start")return 14;
            ((InvokePattern)action).Invoke();
            return 0;
        }
        return reason;
    }
    // Test the whole selection against a real Windows OpenFileDialog on CI.
    static int Test() {
        if(!Exact("deWibe-0.10.13.i\r\npa","deWibe-0.10.13.ipa") ||
           Exact("0.10.12.ipa","0.10.13.ipa") || Exact("fake-0.10.13.ipa","0.10.13.ipa") ||
           Exact("0.10.13.ipa","0.10.13.ipa.bak"))return 25;
        string folder=Path.Combine(Path.GetTempPath(),"deWibe test "+Guid.NewGuid());
        Directory.CreateDirectory(folder);
        string path=Path.Combine(folder,"0.10.13.ipa");
        File.WriteAllText(path,"test");
        using(var form=new Form()){
            form.ClientSize=new Size(600,205);
            string selected=null;
            string serial="00000000-0000000000001111";
            var box=new ComboBox {Left=155,Top=15,Width=420,DropDownStyle=ComboBoxStyle.DropDownList};
            box.Items.Add("iPhone "+serial+" @Wi-Fi");
            box.SelectedIndex=0;
            var label=new Label {Left=8,Top=118,AutoSize=true};
            int clicks=0;
            var start=new Button {Text="Start",Left=150,Top=150,Width=300};
            start.Click+=delegate {clicks++;};
            form.Controls.AddRange(new Control[]{box,label,start});
            int result=99;
            form.MouseUp+=delegate(object sender,MouseEventArgs e){
                if(e.X>100 || e.Y>110)return;
                using(var dialog=new OpenFileDialog()){
                    dialog.Filter="IPA|*.ipa";
                    if(dialog.ShowDialog(form)==DialogResult.OK){selected=dialog.FileName;label.Text=Path.GetFileName(selected).Replace(".ipa",".i\r\npa");}
                }
            };
            form.Shown+=delegate {
                IntPtr h=form.Handle;
                int pid=Process.GetCurrentProcess().Id;
                ThreadPool.QueueUserWorkItem(delegate{
                    result=Choose(h,pid,path);
                    Thread.Sleep(400);
                    int why;
                    if(FileShown(h,pid,Path.Combine(folder,"0.10.12.ipa"),out why))Environment.Exit(26);
                    if(result==0)result=Guard(h,pid,path,serial,false);
                    if(result!=0) Environment.Exit(result);
                    if(clicks!=0)Environment.Exit(21);
                    result=Guard(h,pid,path,serial,true);
                    Thread.Sleep(400);
                    if(result!=0)Environment.Exit(result);
                    if(clicks!=1)Environment.Exit(22);
                    form.BeginInvoke(new Action(form.Close));
                });
            };
            Application.Run(form);
            File.Delete(path);
            Directory.Delete(folder);
            return selected==path?0:10;
        }
    }
    [STAThread] static int Main(string[] args) {
        try {
            SetProcessDPIAware();
            if(args.Length==1 && args[0]=="--self-test")return Test();
            if(args.Length==4 && (args[2]=="--start" || args[2]=="--probe")) {
                if(!File.Exists(args[1]) || Path.GetExtension(args[1])!=".ipa")return 2;
            } else if(args.Length!=2 || !File.Exists(args[1]) || Path.GetExtension(args[1])!=".ipa")return 2;
            for(int i=0;i<50;i++) {
                foreach(var proc in Process.GetProcessesByName("Sideloadly")) using(proc) {
                    IntPtr h;
                    try {
                        h=proc.MainWindowHandle;
                        if(h==IntPtr.Zero || !Title(h).StartsWith("sideloadly") ||
                           !String.Equals(proc.MainModule.FileName,args[0],StringComparison.OrdinalIgnoreCase))continue;
                    } catch {continue;}
                    int result=Choose(h,proc.Id,args[1]);
                    if(result!=0 || args.Length==2)return result;
                    return Guard(h,proc.Id,args[1],args[3],args[2]=="--start");
                }
                Thread.Sleep(180);
            }
            return 3;
        } catch {return 9;}
    }
}
