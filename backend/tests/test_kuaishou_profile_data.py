import unittest
from impl.kuaishou.profile_data import parse_profile

class KuaishouProfileTests(unittest.TestCase):
    def sample(self):
        return {'name':'测试创作者','description':'创作简介','accountId':'快手号：test123','stats':[{'label':k,'value':v} for k,v in [('粉丝','1.2万'),('关注','2'),('获赞','0')]]}
    def test_profile(self):
        data=parse_profile(self.sample())
        self.assertEqual(data['platformAccountId'],'test123')
        self.assertEqual(data['description'],'创作简介')
        self.assertEqual([s['COUNT'] for s in data['stats']],[12000,2,0])
    def test_missing_not_zero(self):
        raw=self.sample();raw['stats'][0]['value']='--'
        with self.assertRaises(ValueError): parse_profile(raw)
    def test_no_invented_id(self):
        raw=self.sample();raw['accountId']=''
        self.assertEqual(parse_profile(raw)['platformAccountId'],'')
