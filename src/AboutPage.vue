<script setup lang="ts">
import Icon from './Icon.vue'

defineProps<{ title?: string }>()

const sections = [
  {
    icon: 'book', title: '这是一个什么样的地方',
    body: '松界是一座只存在于文字里的校园。这里有教学楼、天台、旧图书馆和一家开到很晚的便利店，住着一群毛茸茸的居民。我们把这些角色、他们的关系、他们经历过的季节，一点一点写成档案，再摆在这座站里给人翻阅。',
  },
  {
    icon: 'quote', title: '全部是虚构的',
    body: '站内所有角色、姓名、外貌、性格、对白、剧情、事件、地点、组织与时间线，都是虚构创作。它们不对应任何现实中的个人、团体、学校或机构，也不构成对任何真实事件的描述或影射。如有雷同，纯属巧合。',
  },
  {
    icon: 'map', title: '青岚市与松界校园',
    body: '青岚市、云岚山、青岚湖、青岚河，以及校园里的每一栋楼、每一间教室，都是为这个故事画出来的地图。地图上的坐标、天气与节气只是氛围道具，请勿当作真实地理信息使用。',
  },
  {
    icon: 'users', title: '关于角色',
    body: '角色是原创角色（OC）档案：他们有自己的生日、身高、喜好与脾气，也有写不完的遗憾。角色的观点、选择与命运属于虚构叙事，不代表站方的立场；角色之间出现的亲密、冲突或告别，都是故事需要，请勿代入现实关系。',
  },
  {
    icon: 'chat', title: '访客写下的话',
    body: '论坛帖子、留言与私信由访客本人发布，仅代表发布者的个人观点。站方会清理违法违规、攻击他人或泄露隐私的内容，但不对访客言论的真实性负责。请不要在公开区域填写真实姓名、住址、电话等个人信息。',
  },
  {
    icon: 'shield', title: '一起把它照顾好',
    body: '这里欢迎所有喜欢角色与故事的人：友善讨论、认真创作、允许不同的解读。请不要用角色去攻击现实中的某个人，不要盗用他人的角色设定，也不要把虚构剧情当成现实中的事实传播。',
  },
  {
    icon: 'settings', title: '关于这座站',
    body: '松界是一个在本机运行的小站：角色、图片、留言都存在自己的电脑里，不上传到任何第三方服务器。它还在长，功能会慢慢加，如果你发现哪里坏了，或者想看到什么，去论坛的「频道通知」板块说一声就好。',
  },
]
</script>

<template>
  <div class="about-page">
    <section class="about-hero">
      <img class="about-logo" src="/logo.svg" alt="" width="96" height="96">
      <div>
        <p class="about-kicker">About · 关于我们</p>
        <h1>一座虚构的校园，<br>和住在里面的角色</h1>
        <p class="about-lede">{{ title || '松界 PineVerse' }} 是一个原创角色档案站：记录角色、故事与关系，也留下访客的留言与足迹。</p>
        <div class="about-tags">
          <span>原创角色档案</span><span>虚构世界观</span><span>本地数据</span><span>慢一点更新</span>
        </div>
      </div>
    </section>

    <aside class="about-note" role="note">
      <Icon name="logo" />
      <p><strong>虚构声明</strong>：本站所有角色、剧情、场景、地点与事件均为虚构创作，与现实中的任何人物、团体、事件无关；如有雷同，纯属巧合。站内访客发布的帖子与留言，仅代表发布者本人。</p>
    </aside>

    <div class="about-grid">
      <section v-for="item in sections" :key="item.title" class="panel about-card">
        <h2><Icon :name="item.icon" /> {{ item.title }}</h2>
        <p>{{ item.body }}</p>
      </section>
    </div>

    <section class="panel about-foot">
      <h2><Icon name="sparkles" /> 想更近一点</h2>
      <p>角色档案在 <a href="/characters">角色名录</a>，故事与时间线在 <a href="/characters#world">松界档案</a>，想聊天就去 <a href="/forum">校友论坛</a>。日历里还能看到每个角色的生日。</p>
      <div class="about-actions">
        <a class="about-cta" href="/characters">去看看角色 <span aria-hidden="true">→</span></a>
        <a class="about-link" href="/forum">去论坛坐坐</a>
      </div>
    </section>
  </div>
</template>
