Option Explicit
Dim WshShell, oExec, output
Set WshShell = CreateObject("WScript.Shell")
Set oExec = WshShell.Exec("cmd /c netstat -aon | findstr "":8787"" | findstr ""LISTENING""")
output = oExec.StdOut.ReadAll()
If InStr(output, ":8787") > 0 Then
    WshShell.AppActivate("Agents AI Local")
Else
    Dim currentDir
    currentDir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
    WshShell.CurrentDirectory = currentDir
    WshShell.Run """" & currentDir & "\AgentsAI-Server.exe""", 0, False
    WScript.Sleep 1500
    WshShell.Run "http://127.0.0.1:8787/dashboard"
End If
