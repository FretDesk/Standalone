"""Rebuild the six-page illustrated player guide.
Run tests/review.cjs first to supply the simulated desktop pictures.
"""
from pathlib import Path
import sys
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont

screens, output = map(Path, sys.argv[1:])
for role, face in [('Book', 'segoeui'), ('Bold', 'segoeuib')]:
    fonts.registerFont(TTFont(role, str(Path('C:/Windows/Fonts') / (face + '.ttf'))))
W, H, L, R = 612, 792, 38, 574
c = canvas.Canvas(str(output), pagesize=(W,H), pageCompression=1, invariant=True)
c.setTitle("FretDesk Standalone 1.2.0 | Controller setup and troubleshooting")
c.setAuthor("FretDesk")
c.setSubject("Windows x64 controller setup, Soundcheck and updates")
ink, body, muted, green = '#142027', '#273944', '#506472', '#066752'
mint, pale, rule = '#68EABC', '#E6F7F0', '#D3DFE0'

def box(x,y,w,h,color,r=0):
    c.setFillColor(HexColor(color))
    c.roundRect(x,H-y-h,w,h,r,fill=1,stroke=0)

def txt(x,y,value,size=11,face='Book',color=body,right=False):
    c.setFillColor(HexColor(color))
    c.setFont(face,size)
    (c.drawRightString if right else c.drawString)(x,H-y,value)

def line(y):
    box(L,y,R-L,0.75,rule)

def paragraph(x,y,w,words,size=10.8,leading=15,color=body):
    current=''
    for word in words.split():
        test=(current+' '+word).strip()
        if fonts.stringWidth(test,'Book',size)>w:
            txt(x,y,current,size,'Book',color)
            y+=leading
            current=word
        else:
            current=test
    txt(x,y,current,size,'Book',color)
    return y

def page(n,section,title):
    c.bookmarkPage('guide'+str(n))
    c.addOutlineEntry(section,'guide'+str(n))
    for i,h in enumerate([5,11,16,10,6]):
        box(L+4*i,41-h,2.8,h,green)
    txt(L+26,41,'FretDesk',15,'Bold',ink)
    txt(L+100,40,'Standalone   /   1.2.0',10,'Book',muted)
    txt(R,40,section.upper(),9.5,'Bold',green,True)
    line(55)
    txt(L,95,title,28,'Bold',ink)
    line(751)
    txt(L,769,'FretDesk   /   Windows x64     •     Controller mapper',9,'Book',muted)
    txt(R,769,str(n)+'   /   6',9,'Bold',green,True)

def step(n,y,title,words):
    txt(L,y,f'{n:02d}',13,'Bold',green)
    txt(L+34,y,title,12.5,'Bold',ink)
    return paragraph(L+34,y+17,500,words)

def picture(file,y,caption):
    h=(R-L)*870/1320
    c.drawImage(str(screens/(file+'.png')),L,H-y-h,R-L,h)
    txt(L,y+h+15,caption,9,'Book',muted)

def keys(y):
    box(L,y,R-L,58,ink,6)
    for i,(key,name,detail) in enumerate([
        ('F9','Switch sets','Gameplay or Menu'),
        ('F10','Stop output','Re-enable in FretDesk')]):
        x=L+15+i*263
        box(x,y+13,45,32,'#283D42',4)
        txt(x+22.5+fonts.stringWidth(key,'Bold',14)/2,y+34,key,14,'Bold',mint,True)
        txt(x+57,y+25,name,12,'Bold','#FFFFFF')
        txt(x+57,y+41,detail,10,'Book','#C5D6DA')

page(1,'Player setup','Connect your controller')
assert paragraph(L,119,R-L,
    'Use a compatible controller on a Windows x64 PC with WebView2 and Stage Tour. FretDesk includes its .NET runtime. No game files or Steam settings need to change.',11.2,16)<147
picture('01-Guitar',151,'This example adds a custom layout to the 92 built-in profiles. Screenshots use simulated devices.')
assert step(1,553,'Extract the ZIP outside the game folder.',
    'Close any older FretDesk window. Connect your controller and release the buttons. Open FretDesk Standalone.exe in the extracted folder. Output starts off.')<604
assert step(2,615,'Check the detected profile and port.',
    'Auto-detect selects a clear match or offers a short list. For a generic device, search by name or USB ID and choose the source, port and mode. Refresh checks the current source again.')<665
box(L,675,R-L,58,pale,5)
txt(L+13,696,'No matching profile?',11.5,'Bold',green)
assert paragraph(L+13,712,510,'If Windows sees your controller, select Custom controller below the list. Choose a source and mode, then assign your own inputs. Page 5 walks you through it.',10.3,13)<732
c.showPage()

page(2,'Soundcheck','Check the buttons before you play')
assert paragraph(L,119,R-L,
    'Select Test device or open Soundcheck with a device selected. A lane lights while you hold its control. The counter records new presses. No mapped game keys are sent.',11.2,16)<147
picture('02-Soundcheck',151,'In this example three lanes light up together. The counters show how many times each input was pressed.')
assert step(1,553,'Check single presses, then combinations.',
    'Press each control once. Check for a single hit in the right lane. Try two controls together, then release both. On guitar, add a strum. On drums, try a pad with the kick.')<606
assert step(2,617,'Fix a wrong button.',
    'Select End test. In Gameplay or Menu, click the input name to edit it, or click Learn and press the right button. Guided setup walks through a full set. Use Link sets for matching future edits.')<670
assert step(3,681,'Retest and save a backup.',
    'Use Check in order to find missed controls. Save temporary labels before ending the test. Export layout saves that controller as a JSON file. Import restores it later.')<740
c.showPage()

page(3,'Playing and troubleshooting','In Stage Tour')
assert paragraph(L,120,R-L,'End test, click Enable output, choose Gameplay or Menu and confirm. Keep FretDesk open. Launch the game normally and join as one keyboard player. Select the part and keyboard preset that match your layout. Try a few inputs in solo Practice before starting a song.',11.1,16)<165
keys(173)
txt(L,250,'Both shortcuts work while output is enabled and Stage Tour is in front.',10,'Book',muted)
txt(L,286,'If something feels off',18,'Bold',ink)

def issue(y,title,words):
    line(y-14)
    assert paragraph(L+177,y+3,359,words,10.4,14.3)<y+55
    txt(L,y+3,title,11.2,'Bold',ink)

issue(318,'Silent after Alt+Tab','Return to the game. Release every held control, then press again. Output pauses outside Stage Tour. A button held across a focus change needs a fresh press.')
issue(391,'Wrong buttons or set','Check F9 and the game’s keyboard preset. Verify the physical input in Soundcheck. If it still feels wrong, use the restart steps below.')
issue(464,'No hits in Soundcheck','Wake or pair the controller. Check the receiver, USB mode and port, then Refresh. A listed receiver can be silent. Close other apps using a MIDI port.')
issue(537,'Hits but no game input','End the test and enable output. Confirm Stage Tour is in front and both apps run as a normal user. Reconnects during play require you to enable output again.')
issue(610,'Two notes per press','Stop output. Check for another mapper, a duplicate Steam translation or a second player. Stage Tour can still see the original controller. Use one input path.')
box(L,669,R-L,65,pale,5)
txt(L+13,690,'Restart FretDesk with the controls at rest',11.5,'Bold',green)
assert paragraph(L+13,708,510,'Stop output, close the FretDesk window fully and reopen it. Select the correct profile and port, click Refresh and run Soundcheck. Choose End test, then enable output again.',10.4,14)<731
c.showPage()

page(4,'How it works','How the game receives input')
assert paragraph(L,119,R-L,'FretDesk runs outside Stage Tour. It translates one selected device into the keyboard actions that the game already accepts. The game sees a keyboard player.',11.2,16)<154
box(L,157,R-L,69,ink,5)
for i,(label,note) in enumerate([('01   Read','Windows device'),('02   Map','Action and set'),('03   Send','Keyboard events'),('04   Play','Stage Tour')]):
    x=L+14+i*131
    txt(x,185,label,11.5,'Bold',mint)
    txt(x,204,note,10,'Book','#E6EFF4')
    if i: box(x-10,173,.65,35,'#41535C')

def section(y,title,words):
    txt(L,y,title,14,'Bold',ink)
    return paragraph(L,y+19,R-L,words,10.8,15)

assert section(258,'What runs on the PC',
    'Windows supplies GameInput, XInput, USB HID, joystick, MIDI or shared keyboard input. FretDesk sends mapped key changes with SendInput while Stage Tour is in front. Changed keyboard bindings use a Windows keyboard hook. Soundcheck reads inputs with output off.')<317
assert section(341,'What stays separate',
    'FretDesk checks the foreground process name. It does not read or patch game files, inject game code, install a driver or require Steam Input. Layouts stay in the local app profile. Use Export layout to save a backup or share your controller bindings.')<401
line(417)
txt(L,447,'Where the profiles came from',17,'Bold',ink)
for i,(n,label) in enumerate([('51','Guitars'),('12','Drums'),('13','MIDI drums'),('16','Arcade')]):
    x=L+i*134
    txt(x,484,n,22,'Bold',green)
    txt(x+35,484,label,10.5,'Bold',body)
assert paragraph(L,510,R-L,
    'Compatibility testing covered 52 of the 92 built-in profiles. The mappings draw on controller manuals, receiver IDs, Windows button maps and MIDI note charts. Hardware.html lists the source for each profile. Some adapters are experimental and can behave differently across modes.',10.8,15)<574
assert section(588,'What players have tried',
    'Players reported success with Xbox One RB4 guitars, Wii guitars, raphnet adapters, Guitar Hero III (GH3) guitars and Alesis drum kits. All 92 profiles passed simulated checks in 1.2.0. Of those, 36 are experimental. Physical tests of this build are still needed.')<667
box(L,673,R-L,61,pale,5)
txt(L+13,693,'Reporting a problem',11.5,'Bold',green)
assert paragraph(L+13,710,510,'Include your model, adapter, source, mode, preset and expected button. Compare the Soundcheck result with Practice. Mention if the problem started after switching windows.',10.4,14)<731
c.showPage()
page(5,'Custom controller','Create your own layout')
assert paragraph(L,119,R-L,
    'Use Custom controller when Windows recognizes your device but the built-in profiles do not match its buttons. This saves a separate layout and leaves the presets intact.',11.2,16)<147
picture('06-Custom-controller',151,'Source is how Windows reads the device. Mode is the part you want to play. The USB ID is an optional label.')
assert step(1,553,'Name the controller and choose its mode.',
    'Click Custom controller under the list. Give the layout a name. Choose the input source and a mode, click Create, then select the connected device.')<606
assert step(2,617,'Assign the controls.',
    'Choose Guided setup. Press and release each control when prompted. Skip keeps the current binding. Choose Leave unassigned for a missing control. Use Learn to change one button later.')<670
assert step(3,681,'Test and save.',
    'Choose Try in Soundcheck to check the layout. Click Save bindings before ending the test. Export layout saves a JSON backup you can restore with Import.')<740
c.showPage()
page(6,'Updates','Choose how to update')
assert paragraph(L,119,R-L,
    'Open Updates in the top bar. FretDesk checks the Standalone release page on GitHub. Your profiles and bindings stay on this PC.',11.2,16)<147
picture('07-Updates',151,'The default is Notify me on startup. The controller shown here is simulated.')
assert step(1,553,'Notify me on startup',
    'When a newer version is available, click Update available, then Download update. After verification, close the app and open your usual shortcut to start the new version.')<606
assert step(2,617,'Download automatically',
    'Choose this to download verified versions at startup while idle. FretDesk keeps running until you close it. Save any layout edits before you quit.')<670
assert step(3,681,'Manual checks only',
    'Choose this to skip startup checks. Click Check now whenever you want to look for an update. If GitHub is unavailable, you can still map and play offline.')<740
c.showPage()
c.save()
