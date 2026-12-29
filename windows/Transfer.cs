// Only interact with the IPA area and its newly opened file picker.
// Never press Start, send global keystrokes or read account fields.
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
    // Test the whole selection against a real Windows OpenFileDialog on CI.
    static int Test() {
        string path=Path.Combine(Path.GetTempPath(),"deWibe test "+Guid.NewGuid()+".ipa");
        File.WriteAllText(path,"test");
        using(var form=new Form()){
            form.ClientSize=new Size(600,205);
            string selected=null;
            int result=99;
            form.MouseUp+=delegate(object sender,MouseEventArgs e){
                if(e.X>100 || e.Y>110)return;
                using(var dialog=new OpenFileDialog()){
                    dialog.Filter="IPA|*.ipa";
                    if(dialog.ShowDialog(form)==DialogResult.OK)selected=dialog.FileName;
                }
            };
            form.Shown+=delegate {
                IntPtr h=form.Handle;
                int pid=Process.GetCurrentProcess().Id;
                ThreadPool.QueueUserWorkItem(delegate{
                    result=Choose(h,pid,path);
                    Thread.Sleep(400);
                    if(result!=0) Environment.Exit(result);
                    form.BeginInvoke(new Action(form.Close));
                });
            };
            Application.Run(form);
            File.Delete(path);
            return selected==path?0:10;
        }
    }
    [STAThread] static int Main(string[] args) {
        try {
            SetProcessDPIAware();
            if(args.Length==1 && args[0]=="--self-test")return Test();
            if(args.Length!=2 || !File.Exists(args[1]) || Path.GetExtension(args[1])!=".ipa")return 2;
            for(int i=0;i<50;i++) {
                foreach(var proc in Process.GetProcessesByName("Sideloadly")) using(proc) {
                    IntPtr h;
                    try {
                        h=proc.MainWindowHandle;
                        if(h==IntPtr.Zero || !Title(h).StartsWith("sideloadly") ||
                           !String.Equals(proc.MainModule.FileName,args[0],StringComparison.OrdinalIgnoreCase))continue;
                    } catch {continue;}
                    return Choose(h,proc.Id,args[1]);
                }
                Thread.Sleep(180);
            }
            return 3;
        } catch {return 9;}
    }
}
