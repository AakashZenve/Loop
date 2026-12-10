package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "studio_profiles")
public class StudioProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, unique = true)
    private Long userId;

    @Column(nullable = false)
    private String fullName;

    @Column(nullable = false)
    private String email;

    private String phone;
    private String pageLink;
    private String location;
    private String languages;
    private String photoUrl;
    private String showreelUrl;
    private String primaryRole;

    @Column(columnDefinition = "TEXT")
    private String secondaryRolesJson;

    @Column(columnDefinition = "TEXT")
    private String bio;

    @Column(columnDefinition = "TEXT")
    private String credits;

    @Column(columnDefinition = "TEXT")
    private String experiencesJson;

    @Column(columnDefinition = "TEXT")
    private String youtubeVideosJson;

    private int galleryCount = 0;

    @Column(name = "profile_views", columnDefinition = "bigint default 0 not null")
    private long profileViews = 0L;

    private String instagram;
    private String facebook;
    private String linkedin;
    private String youtube;
    private String imdb;
    private String website;

    private boolean availableForWork = true;
    private boolean publishInDiscover = false;
    private boolean confirmedAge = false;

    private Long crewMemberId;

    private Instant updatedAt;

    public StudioProfile() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getPageLink() { return pageLink; }
    public void setPageLink(String pageLink) { this.pageLink = pageLink; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getLanguages() { return languages; }
    public void setLanguages(String languages) { this.languages = languages; }

    public String getPhotoUrl() { return photoUrl; }
    public void setPhotoUrl(String photoUrl) { this.photoUrl = photoUrl; }

    public String getShowreelUrl() { return showreelUrl; }
    public void setShowreelUrl(String showreelUrl) { this.showreelUrl = showreelUrl; }

    public String getPrimaryRole() { return primaryRole; }
    public void setPrimaryRole(String primaryRole) { this.primaryRole = primaryRole; }

    public String getSecondaryRolesJson() { return secondaryRolesJson; }
    public void setSecondaryRolesJson(String secondaryRolesJson) { this.secondaryRolesJson = secondaryRolesJson; }

    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }

    public String getCredits() { return credits; }
    public void setCredits(String credits) { this.credits = credits; }

    public String getExperiencesJson() { return experiencesJson; }
    public void setExperiencesJson(String experiencesJson) { this.experiencesJson = experiencesJson; }

    public String getYoutubeVideosJson() { return youtubeVideosJson; }
    public void setYoutubeVideosJson(String youtubeVideosJson) { this.youtubeVideosJson = youtubeVideosJson; }

    public int getGalleryCount() { return galleryCount; }
    public void setGalleryCount(int galleryCount) { this.galleryCount = galleryCount; }

    public long getProfileViews() { return profileViews; }
    public void setProfileViews(long profileViews) { this.profileViews = profileViews; }

    public String getInstagram() { return instagram; }
    public void setInstagram(String instagram) { this.instagram = instagram; }

    public String getFacebook() { return facebook; }
    public void setFacebook(String facebook) { this.facebook = facebook; }

    public String getLinkedin() { return linkedin; }
    public void setLinkedin(String linkedin) { this.linkedin = linkedin; }

    public String getYoutube() { return youtube; }
    public void setYoutube(String youtube) { this.youtube = youtube; }

    public String getImdb() { return imdb; }
    public void setImdb(String imdb) { this.imdb = imdb; }

    public String getWebsite() { return website; }
    public void setWebsite(String website) { this.website = website; }

    public boolean isAvailableForWork() { return availableForWork; }
    public void setAvailableForWork(boolean availableForWork) { this.availableForWork = availableForWork; }

    public boolean isPublishInDiscover() { return publishInDiscover; }
    public void setPublishInDiscover(boolean publishInDiscover) { this.publishInDiscover = publishInDiscover; }

    public boolean isConfirmedAge() { return confirmedAge; }
    public void setConfirmedAge(boolean confirmedAge) { this.confirmedAge = confirmedAge; }

    public Long getCrewMemberId() { return crewMemberId; }
    public void setCrewMemberId(Long crewMemberId) { this.crewMemberId = crewMemberId; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
