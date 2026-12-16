#!/usr/bin/env python3
"""Map Azahar (3DS) to the streamed Selkies controller and use Vulkan.
Run inside selkies-panda3ds as ubuntu while Azahar is closed:
    python3 apply-config.py [/home/ubuntu/.config/azahar-emu/qt-config.ini]
Linux joystick layout of the Selkies "Xbox 360 Controller": buttons A0 B1 X2
Y3 LB4 RB5 Back6 Start7 Guide8; axes LX0 LY1 LT2 RX3 RY4 RT5; D-pad hat 0.
"""
import re, sys, shutil
path = sys.argv[1] if len(sys.argv) > 1 else "/home/ubuntu/.config/azahar-emu/qt-config.ini"
G = "guid:030081b85e0400008e02000014010000,port:0"
b = lambda n: f'"button:{n},engine:sdl,{G}"'
hat = lambda d: f'"direction:{d},engine:sdl,{G},hat:0"'
trig = lambda a: f'"axis:{a},direction:+,engine:sdl,{G},threshold:0.5"'
stick = lambda x, y: f'"axis_x:{x},axis_y:{y},deadzone:0.150000,engine:sdl,{G}"'
want = {
    "button_a": b(0), "button_b": b(1), "button_x": b(2), "button_y": b(3),
    "button_l": b(4), "button_r": b(5), "button_select": b(6), "button_start": b(7),
    "button_home": b(8), "button_zl": trig(2), "button_zr": trig(5),
    "button_up": hat("up"), "button_down": hat("down"), "button_left": hat("left"), "button_right": hat("right"),
    "circle_pad": stick(0, 1), "c_stick": stick(3, 4),
}
s = open(path).read()
shutil.copyfile(path, path + ".bak-rv01")
for k, v in want.items():
    s, n = re.subn(rf"^profiles\\1\\{k}=.*$", lambda m: f"profiles\\1\\{k}={v}", s, flags=re.M)
    if not n:
        sys.exit(f"missing key {k}")
    s = re.sub(rf"^profiles\\1\\{k}\\default=.*$", lambda m: f"profiles\\1\\{k}\\default=false", s, flags=re.M)
# Renderer: 2 = Vulkan (1 = OpenGL, which falls back to llvmpipe in the container)
s = re.sub(r"^graphics_api=.*$", lambda m: r"graphics_api=@Variant(\0\0\0\x81\0\0\0\0\0\0\0\x2)", s, flags=re.M)
s = re.sub(r"^graphics_api\\default=.*$", lambda m: r"graphics_api\default=false", s, flags=re.M)
open(path, "w").write(s)
print("azahar config applied")
