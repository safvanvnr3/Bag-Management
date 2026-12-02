"""Fictional BagReceive variants, each a pair of files (A, B) for two MMS with one repeated bag."""
import sys, os, zipfile, re, openpyxl, datetime as dt
out=sys.argv[1]
H=["Sl No","Bag Number","Bag Type","Closed From Office","Closed To Office","Mail List ID","Weight","Received Date"]
A=[["KDA1234500001","PL","Kozhikode PH","Malappuram HO",296761001,12.5],
   ["KDA1234500002","PL","Kozhikode PH","Wandoor SO",296761001,8],
   ["EKM2234500003","L","Ernakulam NSH","Nilambur SO",296761002,4.25],
   ["TCR3234500004","PL","Thrissur PH","Kuttayi SO",296761002,6],
   ["TCR3234500005","SPD","Thrissur PH","Tirunavaya SO",296761003,3.1]]
B=[["PKD4234500006","PL","Palakkad PH","Downhill SO",296762001,7],
   ["PKD4234500007","L","Palakkad PH","Edavanna SO",296762001,2],
   ["TCR3234500005","SPD","Thrissur PH","Tirunavaya SO",296761003,3.1],
   ["CLT5234500008","PL","Kozhikode PH","Paravanna SO",296762002,9],
   ["CLT5234500009","PL","Kozhikode PH","Irimbiliyam SO",296762002,5]]
def book(path,rows,head=H,title=True,footer=None):
    wb=openpyxl.Workbook();ws=wb.active;ws.title="BagReceive"
    if title:ws.append(["Bag Receive Details - Tirur RMS L2U"]);ws.append([])
    ws.append(head)
    for i,r in enumerate(rows,1):ws.append([i,*r,dt.datetime(2026,11,27,21,10)])
    if footer:ws.append(footer)
    wb.save(path)
def strip_r(path):
    zin=zipfile.ZipFile(path);items=[(i,zin.read(i.filename)) for i in zin.infolist()];zin.close()
    with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as z:
        for i,d in items:
            if i.filename.startswith('xl/worksheets/sheet'):d=re.sub(rb' r="[A-Z]*[0-9]+"',b'',d)
            z.writestr(i,d)
def pair(name,a,b,**kw):
    d=os.path.join(out,name);os.makedirs(d,exist_ok=True)
    book(d+'/BagReceive_A.xlsx',a,**kw);book(d+'/BagReceive_B.xlsx',b,**kw);return d
import copy
pair('clean',A,B)
b=copy.deepcopy(B);b[2][4]=296762009;pair('dup_diff_mailid',A,b)
b=copy.deepcopy(B);b[2][1]='';pair('dup_blank_type',A,b)
b=copy.deepcopy(B);b[2][1]='SP';pair('dup_type_label',A,b)
b=copy.deepcopy(B);b[2][2]='THRISSUR PH ';pair('dup_case_space_from',A,b)
d=pair('no_r_attrs',A,B);strip_r(d+'/BagReceive_A.xlsx');strip_r(d+'/BagReceive_B.xlsx')
pair('header_variant',A,B,head=["S.No.","Bag No.","Bag Type","Closed By Office","Closed To Office Name","Mail List Id","Weight (Kg)","Received On"])
a=copy.deepcopy(A);a[0][0]='KDA1234500001​';a[1][0]=' kda1234500002 ';pair('invisible_chars',a,B)
pair('total_footer',A,B,footer=["","Total Bags : 5"])
# Genuine errors: these must still go to review.
b=copy.deepcopy(B);b[2][3]='Kuttayi SO';pair('genuine_conflict_to',A,b)
a=copy.deepcopy(A);a[1][0]='KDA12345';pair('genuine_invalid_bag',a,B)
a=copy.deepcopy(A);a[2][3]='';pair('genuine_missing_to',a,B)
