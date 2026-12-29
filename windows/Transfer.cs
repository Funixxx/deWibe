// A single local OLE file copy to the chosen Sideloadly window. No clicks or typing.
using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

class Transfer : Control {
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point pt);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint flag);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rectangle r);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref Point p);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
    IntPtr target;
    int pid;
    Point anchor;
    bool accepted;
    Stopwatch elapsed = new Stopwatch();
    bool OnTarget() {
        Point p = Cursor.Position;
        int id;
        GetWindowThreadProcessId(target, out id);
        return id == pid && Math.Abs(p.X-anchor.X)<=3 && Math.Abs(p.Y-anchor.Y)<=3
            && GetAncestor(WindowFromPoint(p),2)==target;
    }
    protected override void OnQueryContinueDrag(QueryContinueDragEventArgs e) {
        if(e.EscapePressed || e.KeyState!=0 || !OnTarget() || elapsed.ElapsedMilliseconds>1800)
            e.Action=DragAction.Cancel;
        else e.Action=accepted ? DragAction.Drop : DragAction.Continue;
    }
    protected override void OnGiveFeedback(GiveFeedbackEventArgs e) {
        accepted=(e.Effect & DragDropEffects.Copy)!=0;
        e.UseDefaultCursors=true;
        if(OnTarget()) Cursor.Position=new Point(anchor.X+(Cursor.Position.X==anchor.X?1:0),anchor.Y);
    }
    int SendFile(string path) {
        Rectangle r;
        if(!GetClientRect(target,out r) || r.Width<240 || r.Height<130) return 4;
        anchor=new Point(r.Width/11,r.Height/3);
        if(!ClientToScreen(target,ref anchor) || Control.MouseButtons!=System.Windows.Forms.MouseButtons.None || ModifierKeys!=Keys.None) return 4;
        Point old=Cursor.Position;
        var data=new DataObject();
        data.SetData(DataFormats.FileDrop,new string[]{path});
        IntPtr handle=Handle;
        try {
            Cursor.Position=anchor;
            if(!OnTarget()) return 4;
            elapsed.Start();
            return DoDragDrop(data,DragDropEffects.Copy)==DragDropEffects.Copy ? 0 : 5;
        } finally {
            if(OnTarget()) Cursor.Position=old;
        }
    }
    [STAThread] static int Main(string[] args) {
        try {
            if(args.Length==1 && args[0]=="--self-test") {
                using(var c=new Transfer()) return c.Handle==IntPtr.Zero ? 1 : 0;
            }
            if(args.Length!=2 || !File.Exists(args[1]) || Path.GetExtension(args[1])!=".ipa")return 2;
            SetProcessDPIAware();
            for(int i=0;i<60;i++) {
                foreach(var proc in Process.GetProcessesByName("Sideloadly")) using(proc) {
                    IntPtr h;
                    try {
                        h=proc.MainWindowHandle;
                        if(h==IntPtr.Zero || !proc.MainWindowTitle.StartsWith("Sideloadly",StringComparison.OrdinalIgnoreCase)
                           || !String.Equals(proc.MainModule.FileName,args[0],StringComparison.OrdinalIgnoreCase))continue;
                    } catch {continue;}
                    ShowWindowAsync(h,9);
                    SetForegroundWindow(h);
                    Thread.Sleep(520);
                    using(var c=new Transfer()) {
                        c.target=h;
                        c.pid=proc.Id;
                        return c.SendFile(args[1]);
                    }
                }
                Thread.Sleep(200);
            }
            return 3;
        } catch {return 6;}
    }
}
