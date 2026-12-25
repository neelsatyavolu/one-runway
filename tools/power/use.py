# Used by tools/power.mjs. Reads what every process with TAG in its command line has used: processor seconds, processor energy, graphics seconds; and the machine's energy meter
import ctypes,re,subprocess,sys,json,time
tag=sys.argv[1]; lib=ctypes.CDLL('/usr/lib/libproc.dylib')
tb=(ctypes.c_uint32*2)(); ctypes.CDLL('/usr/lib/libSystem.dylib').mach_timebase_info(tb); k=tb[0]/tb[1]
def use(pid):
    b=(ctypes.c_uint64*80)(); 
    if lib.proc_pid_rusage(pid,6,b): return None
    return b
pids=[int(l.split()[0]) for l in subprocess.run(['ps','-axo','pid=,command='],capture_output=True,text=True).stdout.splitlines() if tag in l and 'use.py' not in l and 'node ' not in l]
cpu=sum((b[2]+b[3])*k/1e9 for p in pids if (b:=use(p)))
gpu=0; raw=subprocess.run(['ioreg','-r','-c','AGXDeviceUserClient','-l'],capture_output=True,text=True).stdout
for block in raw.split('+-o ')[1:]:
    m=re.search(r'IOUserClientCreator" = "pid (\d+)',block)
    if m and int(m[1]) in pids: gpu+=sum(int(x) for x in re.findall(r'accumulatedGPUTime"=(\d+)',block))/1e9
t=subprocess.run(['ioreg','-rn','AppleSmartBattery'],capture_output=True,text=True).stdout
g=lambda n:int(re.search(f'"{n}"=(\\d+)',t)[1])
print(json.dumps(dict(t=time.time(),cpu=cpu,gpu=gpu,load=g('AccumulatedSystemLoad'),n=g('SystemLoadAccumulatorCount'),pids=len(pids))))
