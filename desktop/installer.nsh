; Taking focusX off a Windows computer also takes it off the list of programs that start by themselves. An update keeps it there.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "focusX"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "focusX"
  ${endIf}
!macroend
