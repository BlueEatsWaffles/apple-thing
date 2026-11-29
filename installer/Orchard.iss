; Inno Setup script for Orchard. Built by build.ps1, which passes /DAppVersion=x.y.z

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

[Setup]
AppId={{8C1B5E7A-3F0D-4B8E-9C61-2A7F4D9E0B13}
AppName=Orchard
AppVersion={#AppVersion}
AppVerName=Orchard {#AppVersion}
AppPublisher=Orchard
DefaultDirName={autopf}\Orchard
DefaultGroupName=Orchard
DisableProgramGroupPage=yes
; Installs for the current user without an admin prompt; admins can choose all users.
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=..\dist\installer
OutputBaseFilename=Orchard-Setup-{#AppVersion}
SetupIconFile=..\assets\orchard.ico
UninstallDisplayIcon={app}\Orchard.exe
UninstallDisplayName=Orchard
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "..\dist\Orchard\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
; Clear out the previous version's bundled libraries before copying the new ones.
Type: filesandordirs; Name: "{app}\_internal"

[Icons]
Name: "{autoprograms}\Orchard"; Filename: "{app}\Orchard.exe"
Name: "{autodesktop}\Orchard"; Filename: "{app}\Orchard.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Orchard.exe"; Description: "{cm:LaunchProgram,Orchard}"; Flags: nowait postinstall skipifsilent
