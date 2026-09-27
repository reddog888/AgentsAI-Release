Option Explicit
Dim WshShell, oExec, output, lines, line, parts, pid, item, stopped
Set WshShell = CreateObject("WScript.Shell")
Set oExec = WshShell.Exec("cmd /c netstat -aon | findstr "":8787"" | findstr ""LISTENING""")
output = oExec.StdOut.ReadAll()
stopped = False
lines = Split(output, vbCrLf)
For Each line In lines
    line = Trim(line)
    If InStr(line, "LISTENING") > 0 Then
        parts = Split(line, " ")
        pid = ""
        For Each item In parts
            If Trim(item) <> "" Then pid = Trim(item)
        Next
        If IsNumeric(pid) And pid <> "0" Then
            WshShell.Run "taskkill /F /PID " & pid, 0, True
            stopped = True
        End If
    End If
Next
If stopped Then
    MsgBox "Da TAT Agents AI Local Server!", vbInformation, "Stop Agents AI"
Else
    MsgBox "Server chua chay hoac da tat san!", vbInformation, "Stop Agents AI"
End If
